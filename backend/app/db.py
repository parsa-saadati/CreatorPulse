from collections.abc import Iterator
from pathlib import Path
from typing import Annotated, Literal, Self

from fastapi import Depends, Request
from pydantic import Field, SecretStr, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy import URL, Engine, create_engine
from sqlalchemy.engine import make_url
from sqlalchemy.orm import Session
from sqlalchemy.pool import NullPool

LOCAL_ORIGINS = ",".join(
    f"http://{host}:{port}" for host in ("localhost", "127.0.0.1") for port in (3000, 8000)
)


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=Path(__file__).resolve().parents[2] / ".env",
        extra="ignore",
        hide_input_in_errors=True,
    )

    postgres_user: str = "creatorpulse"
    postgres_db: str = "creatorpulse"
    postgres_password: SecretStr
    managed_url: SecretStr | None = Field(None, validation_alias="DATABASE_URL")
    postgres_host: str = "127.0.0.1"
    postgres_port: int = 55432
    app_env: Literal["development", "production"] = "development"
    jwt_secret: SecretStr = SecretStr("")
    demo_enabled: bool = False
    allowed_origins: str = LOCAL_ORIGINS

    @property
    def origins(self) -> set[str]:
        return {entry.strip() for entry in self.allowed_origins.split(",") if entry.strip()}

    @model_validator(mode="after")
    def validate_config(self) -> Self:
        key = self.jwt_secret.get_secret_value()
        if (key or self.app_env == "production") and len(key.encode()) < 32:
            raise ValueError("JWT_SECRET must have at least 32 bytes")
        if self.app_env == "production" and (
            not self.origins or any(not url.startswith("https://") for url in self.origins)
        ):
            raise ValueError("Set HTTPS ALLOWED_ORIGINS for production")
        return self

    def database_url(self) -> URL:
        if self.managed_url:
            return make_url(self.managed_url.get_secret_value()).set(
                drivername="postgresql+psycopg"
            )
        return URL.create(
            "postgresql+psycopg",
            username=self.postgres_user,
            password=self.postgres_password.get_secret_value(),
            host=self.postgres_host,
            port=self.postgres_port,
            database=self.postgres_db,
        )


def make_engine(settings: Settings) -> Engine:
    if settings.managed_url:
        # Neon handles pooling. Don't retain sockets between function invocations.
        return create_engine(
            settings.database_url(),
            hide_parameters=True,
            poolclass=NullPool,
            connect_args={"connect_timeout": 12, "prepare_threshold": None},
        )
    return create_engine(
        settings.database_url(),
        hide_parameters=True,
        pool_pre_ping=True,
        pool_timeout=3,
        connect_args={"connect_timeout": 3, "options": "-c timezone=UTC"},
    )


def get_db(request: Request) -> Iterator[Session]:
    with Session(request.app.state.engine, expire_on_commit=False) as db:
        yield db


DB = Annotated[Session, Depends(get_db)]
