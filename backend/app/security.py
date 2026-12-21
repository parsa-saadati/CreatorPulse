"""Local, single-process API safeguards. No forwarded client IP is trusted."""

import time
from collections import deque
from threading import Lock

from starlette.datastructures import Headers, MutableHeaders
from starlette.requests import Request
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from app.errors import ApiError, api_error

MAX_BODY = 256 * 1024
WINDOW = 60


class AttemptWindow:
    """Bounded rolling window. Only normalized account names and times live in memory."""

    def __init__(self, total: int, per_account: int):
        self.events: deque[tuple[float, str]] = deque()
        self.lock = Lock()
        self.total = total
        self.per_account = per_account

    def check(self, account: str) -> None:
        with self.lock:
            now = time.monotonic()
            while self.events and self.events[0][0] <= now - WINDOW:
                self.events.popleft()
            if (
                len(self.events) >= self.total
                or sum(name == account for _, name in self.events) >= self.per_account
            ):
                raise ApiError(429, "rate_limited", "Too many attempts. Try again in one minute.")
            self.events.append((now, account))


class ApiGuard:
    def __init__(self, app: ASGIApp):
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)

        async def secured(message: Message):
            if message["type"] == "http.response.start":
                headers = MutableHeaders(scope=message)
                headers["Cache-Control"] = "no-store"
                headers["X-Content-Type-Options"] = "nosniff"
                headers["Referrer-Policy"] = "no-referrer"
                headers["X-Frame-Options"] = "DENY"
                headers["Content-Security-Policy"] = (
                    "frame-ancestors 'none'; object-src 'none'; base-uri 'none'"
                )
                if message["status"] == 429:
                    headers["Retry-After"] = str(WINDOW)
            await send(message)

        if scope["method"] in {"GET", "HEAD", "OPTIONS"}:
            return await self.app(scope, receive, secured)

        request = Request(scope, receive)
        try:
            body = await read_write_request(request)
        except ApiError as exc:
            return await api_error(request, exc)(scope, receive, secured)

        # Replay the bounded body once. Leave disconnect notifications intact.
        sent = False

        async def replay():
            nonlocal sent
            if sent:
                return await receive()
            sent = True
            return {"type": "http.request", "body": body, "more_body": False}

        return await self.app(scope, replay, secured)


async def read_write_request(request: Request) -> bytes:
    headers: Headers = request.headers
    origin = headers.get("origin")
    source = headers.get("sec-fetch-site")
    if (origin is not None and origin not in request.app.state.settings.origins) or (
        origin is None and source is not None and source != "same-origin"
    ):
        raise ApiError(403, "forbidden", "Untrusted request origin.")
    too_large = ApiError(413, "payload_too_large", "Request is too large.")
    if "content-length" in headers:
        try:
            size = int(headers["content-length"])
            if size < 0 or size > MAX_BODY:
                raise too_large
        except ValueError as exc:
            raise ApiError(400, "invalid_input", "Check the request fields.") from exc

    # Check streamed bytes too, including bodies without a Content-Length.
    body = bytearray()
    media = headers.get("content-type", "").split(";", 1)[0].strip().lower()
    async for chunk in request.stream():
        if len(body) + len(chunk) > MAX_BODY:
            raise too_large
        if chunk and media != "application/json":
            raise ApiError(415, "unsupported_media_type", "Send a JSON request.")
        body.extend(chunk)
    return bytes(body)
