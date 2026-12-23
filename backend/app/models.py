from datetime import datetime

from sqlalchemy import Boolean, Column, DateTime, ForeignKey, Integer, JSON, String
from sqlalchemy.dialects.mysql import MEDIUMTEXT
from sqlalchemy.orm import relationship

from .database import Base


def now() -> datetime:
    return datetime.now()


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, autoincrement=True)
    username = Column(String(32), unique=True, nullable=False, index=True)
    password_hash = Column(String(100), nullable=False)
    api_key = Column(String(255), nullable=True)
    created_at = Column(DateTime, default=now, nullable=False)

    sessions = relationship(
        "ChatSession", back_populates="user", cascade="all, delete-orphan"
    )


class ChatSession(Base):
    __tablename__ = "chat_sessions"

    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    title = Column(String(100), nullable=False, default="新对话")
    model = Column(String(20), nullable=False, default="flash")
    created_at = Column(DateTime, default=now, nullable=False)
    updated_at = Column(DateTime, default=now, onupdate=now, nullable=False, index=True)

    user = relationship("User", back_populates="sessions")
    messages = relationship(
        "Message",
        back_populates="session",
        cascade="all, delete-orphan",
        order_by="Message.id",
    )


class Message(Base):
    __tablename__ = "messages"

    id = Column(Integer, primary_key=True, autoincrement=True)
    session_id = Column(
        Integer,
        ForeignKey("chat_sessions.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    role = Column(String(16), nullable=False)  # user / assistant
    content = Column(MEDIUMTEXT, nullable=False, default="")
    reasoning = Column(MEDIUMTEXT, nullable=True)
    search_results = Column(JSON, nullable=True)
    model = Column(String(20), nullable=True)
    thinking_enabled = Column(Boolean, nullable=False, default=False)
    search_enabled = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime, default=now, nullable=False)

    session = relationship("ChatSession", back_populates="messages")
