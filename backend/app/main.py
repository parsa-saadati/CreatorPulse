import secrets
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Literal

from fastapi import FastAPI, Request, Response
from fastapi.exceptions import RequestValidationError
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from app import analytics, auth, campaigns, payouts, submissions
from app.db import Settings, make_engine
from app.errors import ApiError, api_error, validation_error
from app.security import ApiGuard, AttemptWindow


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    settings = Settings()
    app.state.settings = settings
    app.state.login_limits = AttemptWindow(60, 8)
    app.state.register_limits = AttemptWindow(20, 5)
    app.state.demo_limits = AttemptWindow(120, 90)
    app.state.signing_key = settings.jwt_secret.get_secret_value() or secrets.token_urlsafe(48)
    engine = make_engine(settings)
    app.state.engine = engine
    try:
        yield
    finally:
        engine.dispose()


app = FastAPI(title="CreatorPulse", version="1.0.0", lifespan=lifespan)
app.add_exception_handler(ApiError, api_error)
app.add_exception_handler(RequestValidationError, validation_error)
app.include_router(analytics.router, prefix="/api/v1")
app.include_router(auth.router, prefix="/api/v1")
app.include_router(campaigns.router, prefix="/api/v1")
app.include_router(submissions.router, prefix="/api/v1")
app.include_router(payouts.router, prefix="/api/v1")


app.add_middleware(ApiGuard)


class Health(BaseModel):
    status: Literal["ok", "unavailable"]
    database: Literal["connected", "unavailable"]


@app.get("/api/v1/health", responses={503: {"model": Health}})
def health(request: Request, response: Response) -> Health:
    try:
        with request.app.state.engine.connect() as connection:
            connection.execute(text("SELECT 1"))
    except SQLAlchemyError:
        response.status_code = 503
        return Health(status="unavailable", database="unavailable")
    return Health(status="ok", database="connected")
