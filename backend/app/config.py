"""Application settings, loaded from environment / .env via pydantic-settings."""
from __future__ import annotations

from functools import lru_cache

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

_WEAK_SECRETS = {
    "",
    "change-me",
    "changeme",
    "secret",
    "replace_with_64_char_random_hex",
    "please-change-me",
}


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env", env_file_encoding="utf-8", extra="ignore"
    )

    # Core
    secret_key: str
    environment: str = "development"

    # Database
    database_url: str

    # Cookies / sessions
    session_cookie_name: str = "scanasaurus_session"
    cookie_secure: bool = True
    cookie_samesite: str = "strict"
    session_idle_minutes: int = 30
    session_absolute_hours: int = 12

    # Auth / lockout
    max_login_attempts: int = 5
    lockout_minutes: int = 5
    min_password_length: int = 12

    # Seed
    admin_username: str = "admin"
    admin_password: str | None = None
    default_project_code: str = "ovVhjwB2Vdy"
    default_project_title: str = "Riverside Office Loft"
    default_project_description: str = (
        "Open-plan office fit-out, third floor, including reception and conference suite."
    )

    # Rate limits (slowapi syntax)
    login_rate_limit: str = "10/minute"
    quote_rate_limit: str = "5/minute"

    @property
    def is_production(self) -> bool:
        return self.environment.strip().lower() in {"production", "prod"}

    @field_validator("secret_key")
    @classmethod
    def _secret_must_be_strong(cls, value: str) -> str:
        if value.strip().lower() in _WEAK_SECRETS or len(value) < 32:
            raise ValueError(
                "SECRET_KEY must be a unique random value of at least 32 characters. "
                'Generate one with: python -c "import secrets; print(secrets.token_hex(32))"'
            )
        return value


@lru_cache
def get_settings() -> Settings:
    return Settings()  # type: ignore[call-arg]
