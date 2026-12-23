import os
from pathlib import Path

from dotenv import load_dotenv

# 本地开发时自动加载 backend/.env（不会覆盖已存在的环境变量，Docker 由 compose 注入）
load_dotenv(Path(__file__).resolve().parent.parent / ".env")


def _split_origins(value: str) -> list[str]:
    return [item.strip() for item in value.split(",") if item.strip()]


class Settings:
    """全部配置均来自环境变量，便于本地、测试与 Docker 部署复用。"""

    def __init__(self) -> None:
        # 数据库
        self.db_host = os.getenv("DB_HOST", "127.0.0.1")
        self.db_port = int(os.getenv("DB_PORT", "3306"))
        self.db_user = os.getenv("DB_USER", "root")
        self.db_password = os.getenv("DB_PASSWORD", "root")
        self.db_name = os.getenv("DB_NAME", "deepseek_chat")

        # 鉴权
        self.jwt_secret = os.getenv("JWT_SECRET", "deepseek-chat-exam-secret-2026-change-me")
        self.jwt_algorithm = "HS256"
        self.jwt_expire_hours = int(os.getenv("JWT_EXPIRE_HOURS", "168"))

        # CORS
        origins = os.getenv(
            "CORS_ORIGINS",
            "http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000,http://127.0.0.1:3000",
        )
        self.cors_origins = _split_origins(origins)

        # 大模型
        self.llm_api_key = os.getenv("LLM_API_KEY") or os.getenv("DEEPSEEK_API_KEY", "")
        self.llm_base_url = os.getenv("LLM_BASE_URL", "https://api.deepseek.com").rstrip("/")
        self.llm_model_flash = os.getenv("LLM_MODEL_FLASH", "deepseek-flash")
        self.llm_model_pro = os.getenv("LLM_MODEL_PRO", "deepseek-v4-pro")

        # 联网搜索
        self.tavily_api_key = os.getenv("TAVILY_API_KEY", "")


settings = Settings()
