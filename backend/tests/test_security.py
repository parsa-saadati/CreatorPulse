import json
from concurrent.futures import ThreadPoolExecutor

import pytest

from app.errors import ApiError
from app.main import app
from app.security import MAX_BODY, AttemptWindow
from scripts.check_gemini import EXPECTED, assess


def test_headers_and_content(client):
    url = "/api/v1/auth/register"
    replies = [
        (client.get("/api/v1/auth/me"), 401),
        (client.post(url, headers={"Origin": "null"}, json={}), 403),
        (client.post(url, content=b"{}", headers={"content-type": "text/plain"}), 415),
        (
            client.post(
                url, content=b"x" * (MAX_BODY + 1), headers={"content-type": "application/json"}
            ),
            413,
        ),
        (
            client.post(
                url,
                content=iter([b"x" * MAX_BODY, b"y"]),
                headers={"content-type": "application/json"},
            ),
            413,
        ),
        (client.post(url, json={}), 422),
    ]
    for response, status in replies:
        assert response.status_code == status
        assert response.headers["cache-control"] == "no-store"
        assert response.headers["x-content-type-options"] == "nosniff"
        assert response.headers["x-frame-options"] == "DENY"
        assert "frame-ancestors 'none'" in response.headers["content-security-policy"]


def test_limits_expire_and_do_not_block_other_accounts(client, monkeypatch):
    limits = app.state.login_limits
    limits.per_account = 1
    now = [100.0]
    monkeypatch.setattr("app.security.time", type("Clock", (), {"monotonic": lambda: now[0]}))

    def attempt(email):
        return client.post(
            "/api/v1/auth/login", json={"email": email, "password": "test-placeholder"}
        )

    assert attempt("sample@example.org").status_code == 401
    blocked = attempt("Sample@example.org")
    assert blocked.status_code == 429 and blocked.headers["retry-after"] == "60"
    assert blocked.json()["code"] == "rate_limited"
    assert "test-placeholder" not in blocked.text
    assert attempt("other@example.org").status_code == 401
    now[0] += 60
    assert attempt("sample@example.org").status_code == 401


def test_concurrent_window():
    limits = AttemptWindow(4, 3)

    def accept(name):
        try:
            limits.check(name)
        except ApiError as e:
            assert e.status == 429
            return False
        return True

    with ThreadPoolExecutor(4) as pool:
        assert sum(pool.map(accept, ["one"] * 8)) == 3
        assert sum(pool.map(accept, ["two", "three"])) == 1


@pytest.mark.parametrize(
    ("code", "message", "expected"),
    [
        (503, "UNAVAILABLE", "unavailable"),
        (429, "RESOURCE_EXHAUSTED", "quota_or_rate"),
        (403, "PERMISSION_DENIED", "permission_denied"),
        (404, "NOT_FOUND", "not_found"),
    ],
)
def test_provider_errors_are_redacted(code, message, expected):
    assert assess(code, {"error": {"message": message + " internal"}}) == expected


def test_only_exact_synthetic_fields_pass():
    def result(value):
        return assess(
            200,
            {
                "candidates": [
                    {"finishReason": "STOP", "content": {"parts": [{"text": json.dumps(value)}]}}
                ]
            },
        )

    assert result(EXPECTED) == "verified"
    assert result({**EXPECTED, "duration_b": False}) == "mismatch_duration_b"
    assert result({**EXPECTED, "duration": 15.0}) == "mismatch_duration"
    assert result({**EXPECTED, "extra": "x"}) == "wrong_fields"
    assert assess(200, {}) == "malformed"
