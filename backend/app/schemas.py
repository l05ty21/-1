from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, Field


# ---------- 用户 / 鉴权 ----------
class RegisterRequest(BaseModel):
    username: str = Field(min_length=3, max_length=32)
    password: str = Field(min_length=6, max_length=64)


class LoginRequest(BaseModel):
    username: str = Field(min_length=1, max_length=32)
    password: str = Field(min_length=1, max_length=64)


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    username: str
    has_api_key: bool = False
    created_at: datetime


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class ApiKeyUpdate(BaseModel):
    api_key: Optional[str] = Field(default=None, max_length=255)


class ApiKeyOut(BaseModel):
    has_api_key: bool
    masked_key: Optional[str] = None


class BalanceOut(BaseModel):
    balance: str
    currency: str = "CNY"
    is_available: bool
    demo: bool = False
    message: Optional[str] = None


# ---------- 会话 / 消息 ----------
class SessionCreate(BaseModel):
    title: Optional[str] = Field(default=None, max_length=100)


class SessionRename(BaseModel):
    title: str = Field(min_length=1, max_length=100)


class SessionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    model: str
    created_at: datetime
    updated_at: datetime


class MessageOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    role: str
    content: str
    reasoning: Optional[str] = None
    search_results: Optional[list] = None
    model: Optional[str] = None
    thinking_enabled: bool = False
    search_enabled: bool = False
    created_at: datetime


class ChatRequest(BaseModel):
    session_id: Optional[int] = None
    message: str = Field(min_length=1, max_length=8000)
    model: Literal["flash", "pro"] = "flash"
    thinking: bool = False
    search: bool = False
    regenerate: bool = False
