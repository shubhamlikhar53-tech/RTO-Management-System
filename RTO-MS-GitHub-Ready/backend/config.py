from pathlib import Path
import secrets
from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=ROOT_DIR / ".env", env_file_encoding="utf-8", extra="ignore")

    admin_passcode: str = Field(default="", alias="ADMIN_PASSCODE")
    session_secret: str = Field(default_factory=lambda: secrets.token_urlsafe(32), alias="SESSION_SECRET")
    db_path: Path = Field(default=ROOT_DIR / "data" / "rto_ms.db", alias="RTO_DB_PATH")
    session_ttl_hours: int = 12
    jwt_algorithm: str = "HS256"

    @field_validator("session_secret", mode="before")
    @classmethod
    def _ensure_non_empty_secret(cls, value: str | None) -> str:
        if isinstance(value, str) and value.strip():
            return value.strip()
        return secrets.token_urlsafe(32)

    @field_validator("db_path", mode="before")
    @classmethod
    def _ensure_valid_db_path(cls, value: str | Path | None) -> Path:
        if value is None or (isinstance(value, str) and not value.strip()):
            return ROOT_DIR / "data" / "rto_ms.db"
        p = Path(value)
        return p if p.is_absolute() else (ROOT_DIR / p)

    @property
    def backup_dir(self) -> Path:
        return self.db_path.parent / "backups"


settings = Settings()
settings.db_path.parent.mkdir(parents=True, exist_ok=True)
settings.backup_dir.mkdir(parents=True, exist_ok=True)
