import asyncio
import time
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.exc import SQLAlchemyError

from . import models  # noqa: F401  (注册 ORM 模型，确保 create_all 建表)
from .config import settings
from .database import Base, engine, ensure_database
from .routers import auth, chat, sessions, user


@asynccontextmanager
async def lifespan(_: FastAPI):
    # 等待 MySQL 就绪（Docker 启动场景），随后自动建库建表
    last_error: Exception | None = None
    for _attempt in range(20):
        try:
            ensure_database()
            Base.metadata.create_all(bind=engine)
            last_error = None
            break
        except (SQLAlchemyError, Exception) as exc:  # noqa: BLE001
            last_error = exc
            await asyncio.sleep(1.5)
    if last_error is not None:
        print(f"[WARN] 数据库初始化失败：{last_error}")
    yield


app = FastAPI(
    title="DeepSeek 聊天页面 API",
    version="1.0.0",
    description="React + FastAPI + MySQL 的 DeepSeek 聊天页面后端",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins or ["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
async def health():
    return {
        "status": "ok",
        "service": "deepseek-chat-backend",
        "version": "1.0.0",
        "time": time.strftime("%Y-%m-%d %H:%M:%S"),
    }


app.include_router(auth.router)
app.include_router(sessions.router)
app.include_router(chat.router)
app.include_router(user.router)
