from typing import Optional

import httpx
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from ..config import settings
from ..database import get_db
from ..deps import get_current_user
from ..models import User
from ..schemas import ApiKeyOut, ApiKeyUpdate, BalanceOut
from ..services.llm import resolve_api_key

router = APIRouter(prefix="/api/user", tags=["用户设置"])


def mask_key(key: str) -> str:
    if len(key) <= 8:
        return "****"
    return f"{key[:3]}****{key[-4:]}"


@router.get("/balance", response_model=BalanceOut)
async def get_balance(current_user: User = Depends(get_current_user)):
    key = resolve_api_key(current_user.api_key)
    if not key:
        return BalanceOut(
            balance="演示模式",
            is_available=False,
            demo=True,
            message="未配置 API Key，当前使用内置演示引擎",
        )

    try:
        async with httpx.AsyncClient(timeout=8) as client:
            resp = await client.get(
                f"{settings.llm_base_url}/user/balance",
                headers={"Authorization": f"Bearer {key}"},
            )
        if resp.status_code == 200:
            data = resp.json()
            infos = data.get("balance_infos") or []
            if infos:
                info = infos[0]
                currency = info.get("currency", "CNY")
                total = info.get("total_balance", "0.00")
                return BalanceOut(
                    balance=f"{currency} {total}",
                    currency=currency,
                    is_available=bool(data.get("is_available", True)),
                    demo=False,
                )
            return BalanceOut(
                balance="已配置 API Key",
                is_available=True,
                demo=False,
                message="模型服务未返回余额信息",
            )
    except Exception:  # noqa: BLE001
        pass

    # 兼容不支持 /user/balance 的 OpenAI 协议网关
    return BalanceOut(
        balance="已配置 API Key",
        is_available=True,
        demo=False,
        message="当前模型服务不支持余额查询",
    )


@router.put("/api-key", response_model=ApiKeyOut)
def update_api_key(
    payload: ApiKeyUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    key: Optional[str] = (payload.api_key or "").strip()
    if key and len(key) < 8:
        raise HTTPException(status_code=400, detail="API Key 格式不正确，长度过短")
    if key:
        current_user.api_key = key
    else:
        current_user.api_key = None
    db.commit()
    db.refresh(current_user)
    return ApiKeyOut(
        has_api_key=bool(current_user.api_key),
        masked_key=mask_key(current_user.api_key) if current_user.api_key else None,
    )
