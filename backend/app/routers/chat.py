import asyncio
import json
from typing import AsyncIterator, Optional

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from ..database import SessionLocal, get_db
from ..deps import get_current_user
from ..models import ChatSession, Message, User, now
from ..schemas import ChatRequest
from ..services.llm import (
    LLMError,
    build_system_prompt,
    is_demo_mode,
    stream_llm,
)
from ..services.search import web_search
from .sessions import get_owned_session

router = APIRouter(prefix="/api/chat", tags=["流式对话"])

HISTORY_LIMIT = 20


def sse(event: str, data: dict) -> str:
    return f"event: {event}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"


def make_title(message: str) -> str:
    title = " ".join(message.strip().split())
    return (title[:24] or "新对话")


def _persist_assistant(
    *,
    session_id: int,
    content: str,
    reasoning: str,
    search_results: Optional[list],
    model: str,
    thinking: bool,
    search: bool,
) -> Optional[int]:
    """独立数据库会话持久化助手消息，避免流式生成期间占用请求级 Session。"""
    if not content and not reasoning:
        return None
    with SessionLocal() as db:
        session = db.get(ChatSession, session_id)
        if session is None:
            return None  # 流式输出过程中会话可能已被用户删除。
        msg = Message(
            session_id=session_id,
            role="assistant",
            content=content,
            reasoning=reasoning or None,
            search_results=search_results or None,
            model=model,
            thinking_enabled=thinking,
            search_enabled=search,
        )
        db.add(msg)
        if session is not None:
            session.updated_at = now()
            session.model = model
        db.commit()
        db.refresh(msg)
        return msg.id


@router.post("/stream")
async def chat_stream(
    payload: ChatRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    message_text = payload.message.strip()
    if not message_text:
        raise HTTPException(status_code=400, detail="消息内容不能为空")

    user_id = current_user.id
    user_api_key = current_user.api_key

    # ---------- 会话与用户消息（返回流之前完成校验/落库） ----------
    if payload.session_id is not None:
        session = get_owned_session(db, current_user, payload.session_id)
    else:
        session = ChatSession(
            user_id=user_id,
            title=make_title(message_text),
            model=payload.model,
        )
        db.add(session)
        db.commit()
        db.refresh(session)

    user_msg: Optional[Message] = None
    if payload.regenerate:
        # 重新生成：删除最后一条助手消息，复用最后一条用户消息，不重复落库
        latest = (
            db.query(Message)
            .filter(Message.session_id == session.id)
            .order_by(Message.id.desc())
            .limit(2)
            .all()
        )
        if latest and latest[0].role == "assistant":
            db.delete(latest[0])
            db.flush()
        last = (
            db.query(Message)
            .filter(Message.session_id == session.id)
            .order_by(Message.id.desc())
            .first()
        )
        if last and last.role == "user" and last.content == message_text:
            user_msg = last
        else:
            user_msg = Message(
                session_id=session.id,
                role="user",
                content=message_text,
                model=payload.model,
                thinking_enabled=payload.thinking,
                search_enabled=payload.search,
            )
            db.add(user_msg)
    else:
        user_msg = Message(
            session_id=session.id,
            role="user",
            content=message_text,
            model=payload.model,
            thinking_enabled=payload.thinking,
            search_enabled=payload.search,
        )
        db.add(user_msg)

    # 首条消息自动更新默认标题
    if session.title in ("新对话", "") and not payload.regenerate:
        session.title = make_title(message_text)
    session.model = payload.model
    session.updated_at = now()
    db.commit()

    # 提取纯数据给流式生成器（不持有 ORM 实例）
    history_rows = (
        db.query(Message)
        .filter(Message.session_id == session.id)
        .order_by(Message.id.asc())
        .all()
    )
    history = [
        {"role": row.role, "content": row.content}
        for row in history_rows[-HISTORY_LIMIT:]
        if row.content
    ]
    session_id = session.id
    session_title = session.title
    demo_mode = is_demo_mode(user_api_key)

    async def event_generator() -> AsyncIterator[str]:
        yield sse(
            "session",
            {"session_id": session_id, "title": session_title, "model": payload.model},
        )

        search_results: list[dict] = []
        if payload.search:
            yield sse("search", {"status": "start", "query": message_text, "results": []})
            try:
                search_results = await web_search(message_text, demo=demo_mode)
            except Exception:  # noqa: BLE001
                search_results = []
            yield sse(
                "search",
                {
                    "status": "done",
                    "query": message_text,
                    "results": search_results,
                },
            )

        messages = [
            {
                "role": "system",
                "content": build_system_prompt(payload.thinking, search_results),
            },
            *history,
        ]

        content_parts: list[str] = []
        reasoning_parts: list[str] = []
        error_text: Optional[str] = None

        try:
            async for kind, delta in stream_llm(
                messages,
                model=payload.model,
                thinking=payload.thinking,
                api_key=user_api_key,
                search_results=search_results,
            ):
                if kind == "reasoning":
                    reasoning_parts.append(delta)
                    yield sse("reasoning", {"delta": delta})
                elif kind == "content":
                    content_parts.append(delta)
                    yield sse("content", {"delta": delta})
        except asyncio.CancelledError:
            # 客户端点击停止/断开连接：保存已生成的部分内容
            _persist_assistant(
                session_id=session_id,
                content="".join(content_parts),
                reasoning="".join(reasoning_parts),
                search_results=search_results,
                model=payload.model,
                thinking=payload.thinking,
                search=payload.search,
            )
            raise
        except LLMError as exc:
            error_text = str(exc)
        except Exception as exc:  # noqa: BLE001
            error_text = f"生成回答时发生异常：{type(exc).__name__}"

        if error_text:
            yield sse("error", {"message": error_text})

        message_id = _persist_assistant(
            session_id=session_id,
            content="".join(content_parts),
            reasoning="".join(reasoning_parts),
            search_results=search_results,
            model=payload.model,
            thinking=payload.thinking,
            search=payload.search,
        )

        yield sse(
            "done",
            {
                "message_id": message_id,
                "session_id": session_id,
                "title": session_title,
                "demo": demo_mode,
            },
        )

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache, no-transform",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )
