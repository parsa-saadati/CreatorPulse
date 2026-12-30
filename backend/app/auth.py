import secrets
from datetime import UTC, datetime, timedelta
from typing import Annotated, Literal
from uuid import UUID, uuid4

import jwt
from argon2 import PasswordHasher, Type
from argon2.exceptions import InvalidHashError, VerificationError
from fastapi import APIRouter, Depends, Request, Response
from fastapi.security import APIKeyCookie
from pydantic import BaseModel, ConfigDict, EmailStr, Field, SecretStr, StringConstraints
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert

from app.db import DB
from app.errors import ApiError
from app.models import AuditLog, User
from app.seed import GUEST_LIFETIME, guest_pair

router = APIRouter(prefix="/auth", tags=["Authentication"])
COOKIE = "cp_session"
TTL = timedelta(hours=8)
ISSUER = "creatorpulse"
hasher = PasswordHasher(type=Type.ID)
DUMMY_HASH = hasher.hash(secrets.token_urlsafe())
read_cookie = APIKeyCookie(name=COOKIE, auto_error=False)
Role = Literal["creator", "brand_admin"]


class Login(BaseModel, extra="forbid"):
    email: EmailStr
    password: SecretStr = Field(min_length=8, max_length=1024)


class Register(Login):
    full_name: Annotated[
        str,
        StringConstraints(
            strip_whitespace=True, min_length=1, max_length=120, pattern=r"^[^\x00]+$"
        ),
    ]
    role: Role


class Demo(BaseModel, extra="forbid"):
    role: Role


class Account(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    email: str
    full_name: str
    role: Role
    is_demo: bool


def decode(request: Request, token: str | None) -> tuple[UUID, UUID] | None:
    if not token:
        return None
    try:
        data = jwt.decode(
            token,
            request.app.state.signing_key,
            algorithms=["HS256"],
            issuer=ISSUER,
            options={"require": ["exp", "iat", "sub", "jti"]},
        )
        return UUID(data["sub"]), UUID(data["jti"])
    except (jwt.InvalidTokenError, ValueError, TypeError, AttributeError):
        return None


def current_user(
    request: Request, db: DB, token: Annotated[str | None, Depends(read_cookie)]
) -> User:
    identity = decode(request, token)
    if identity:
        uid, sid = identity
        revoked = (
            select(AuditLog.id)
            .where(
                AuditLog.entity_type == "session",
                AuditLog.entity_id == sid,
                AuditLog.action == "session.revoked",
            )
            .exists()
        )
        user = db.scalar(select(User).where(User.id == uid, ~revoked))
        if user and user.workspace_id and user.created_at + GUEST_LIFETIME <= datetime.now(UTC):
            raise ApiError(401, "unauthenticated", "Demo session expired.")
        if user and (not user.is_demo or request.app.state.settings.demo_enabled):
            return user
    raise ApiError(401, "unauthenticated", "Sign in to continue.")


CurrentUser = Annotated[User, Depends(current_user)]


def require_brand(user: CurrentUser) -> User:
    if user.role != "brand_admin":
        raise ApiError(403, "forbidden", "This role cannot perform this action.")
    return user


Brand = Annotated[User, Depends(require_brand)]


def require_creator(user: CurrentUser) -> User:
    if user.role != "creator":
        raise ApiError(403, "forbidden", "This role cannot perform this action.")
    return user


Creator = Annotated[User, Depends(require_creator)]


def revoke(request: Request, db: DB) -> None:
    identity = decode(request, request.cookies.get(COOKIE))
    if identity:
        uid, sid = identity
        if db.get(User, uid):
            # The session UUID makes repeated revocations idempotent.
            db.execute(
                insert(AuditLog)
                .values(
                    id=sid,
                    actor_id=uid,
                    entity_id=sid,
                    entity_type="session",
                    action="session.revoked",
                )
                .on_conflict_do_nothing()
            )


def start_session(request: Request, response: Response, db: DB, user: User) -> User:
    revoke(request, db)
    now = datetime.now(UTC)
    token = jwt.encode(
        {"iss": ISSUER, "sub": str(user.id), "jti": str(uuid4()), "iat": now, "exp": now + TTL},
        request.app.state.signing_key,
        algorithm="HS256",
    )
    db.commit()
    response.set_cookie(
        COOKIE,
        token,
        max_age=int(TTL.total_seconds()),
        path="/",
        secure=request.app.state.settings.app_env == "production",
        httponly=True,
        samesite="lax",
    )
    return user


@router.post("/register", status_code=201, response_model=Account)
def register(body: Register, request: Request, response: Response, db: DB):
    request.app.state.register_limits.check(body.email.lower())
    hashed = hasher.hash(body.password.get_secret_value())
    user = db.scalar(
        insert(User)
        .values(
            email=body.email.lower(), full_name=body.full_name, role=body.role, password_hash=hashed
        )
        .on_conflict_do_nothing(index_elements=[User.email])
        .returning(User)
    )
    if not user:
        raise ApiError(409, "email_taken", "Email already registered.")
    return start_session(request, response, db, user)


@router.post("/login", response_model=Account)
def login(body: Login, request: Request, response: Response, db: DB):
    request.app.state.login_limits.check(body.email.lower())
    user = db.scalar(select(User).where(User.email == body.email.lower(), ~User.is_demo))
    password = body.password.get_secret_value()
    try:
        valid = hasher.verify(user.password_hash if user else DUMMY_HASH, password)
    except (VerificationError, InvalidHashError):
        valid = False
    if not user or not valid:
        raise ApiError(401, "invalid_credentials", "Invalid email or password.")
    if hasher.check_needs_rehash(user.password_hash):
        user.password_hash = hasher.hash(password)
    return start_session(request, response, db, user)


@router.post("/demo-login", response_model=Account)
def demo_login(body: Demo, request: Request, response: Response, db: DB):
    request.app.state.demo_limits.check(body.role)
    if request.app.state.settings.demo_enabled:
        workspace_id = None
        if request.app.state.settings.app_env == "production":
            try:
                account = current_user(request, db, request.cookies.get(COOKIE))
            except ApiError as exc:
                if exc.status != 401:
                    raise
            else:
                workspace_id = account.workspace_id
            if workspace_id is None:
                return start_session(request, response, db, guest_pair(db, body.role))
        user = db.scalar(
            select(User).where(
                User.role == body.role, User.is_demo, User.workspace_id == workspace_id
            )
        )
        if user:
            return start_session(request, response, db, user)
    raise ApiError(403, "demo_disabled", "Demo login is disabled.")


@router.get("/me", response_model=Account)
def me(user: CurrentUser):
    return user


@router.post("/logout", status_code=204)
def logout(request: Request, response: Response, db: DB, user: CurrentUser) -> None:
    revoke(request, db)
    db.commit()
    response.delete_cookie(
        COOKIE,
        path="/",
        secure=request.app.state.settings.app_env == "production",
        httponly=True,
        samesite="lax",
    )
