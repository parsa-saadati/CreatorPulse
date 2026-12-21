from datetime import UTC, datetime, timedelta

import jwt
import pytest
from sqlalchemy import select

from app.auth import COOKIE
from app.main import app
from app.models import User

AUTH = "/api/v1/auth"
ME = AUTH + "/me"
ACCOUNT = {
    "full_name": "Sam Lee",
    "email": "Sam@example.org",
    "role": "creator",
    "password": "example123",
}


def test_session_lifecycle(client, db):
    assert client.get(ME).status_code == 401
    result = client.post(AUTH + "/register", json=ACCOUNT)
    assert result.status_code == 201, result.text
    assert set(result.json()) == {"id", "email", "full_name", "role", "is_demo"}
    assert result.json()["email"] == "sam@example.org"
    assert not result.json()["is_demo"]
    assert db.scalar(select(User.password_hash)).startswith("$argon2id$")
    db.commit()
    cookie = result.headers["set-cookie"].lower()
    assert "httponly" in cookie and "samesite=lax" in cookie and "path=/" in cookie
    assert client.get(ME).json() == result.json()
    duplicate = client.post(AUTH + "/register", json={**ACCOUNT, "email": "sam@example.org"})
    assert duplicate.status_code == 409 and duplicate.json()["code"] == "email_taken"
    original = client.cookies[COOKIE]
    logout = client.post(AUTH + "/logout")
    assert logout.status_code == 204 and not logout.content and COOKIE not in client.cookies
    assert client.get(ME, headers={"Cookie": f"{COOKIE}={original}"}).status_code == 401
    for email in ["Sam@example.org", "other@example.org"]:
        wrong = client.post(AUTH + "/login", json={"email": email, "password": "wrong-password"})
        assert wrong.status_code == 401 and wrong.json()["code"] == "invalid_credentials"
    login = client.post(
        AUTH + "/login", json={"email": ACCOUNT["email"], "password": ACCOUNT["password"]}
    )
    assert login.status_code == 200 and login.json() == result.json()
    assert client.cookies[COOKIE] != original


@pytest.mark.parametrize(
    "change",
    [
        {"password": "short"},
        {"email": "bad"},
        {"role": "owner"},
        {"is_demo": True},
        {"full_name": " "},
        {"full_name": "bad\x00"},
    ],
)
def test_invalid_registration(client, change):
    body = {**ACCOUNT, **change}
    response = client.post(AUTH + "/register", json=body)
    assert response.status_code == 422 and response.json()["code"] == "invalid_input"
    assert body["password"] not in response.text


def test_demo_switch_and_disable(client, seeded):
    path = AUTH + "/demo-login"
    assert client.post(path, json={"role": "brand_admin"}).json()["is_demo"]
    old = client.cookies[COOKIE]
    assert client.post(path, json={"role": "creator"}).json()["role"] == "creator"
    assert client.get(ME).json()["role"] == "creator"
    assert client.get(ME, headers={"Cookie": f"{COOKIE}={old}"}).status_code == 401
    app.state.settings.demo_enabled = False
    assert client.post(path, json={"role": "brand_admin"}).status_code == 403
    assert client.get(ME).status_code == 401


def test_invalid_sessions(client, signup):
    signup("one")
    key = app.state.signing_key
    claims = jwt.decode(client.cookies[COOKIE], key, algorithms=["HS256"])
    claims["exp"] = datetime.now(UTC) - timedelta(minutes=1)
    expired = jwt.encode(claims, key, algorithm="HS256")
    client.cookies.clear()
    for token in ["invalid", expired]:
        assert client.get(ME, headers={"Cookie": f"{COOKIE}={token}"}).status_code == 401


def test_origins_and_production_cookie(client):
    for headers in [
        {"Origin": "https://other.example"},
        {"Origin": "null"},
        {"Sec-Fetch-Site": "cross-site"},
    ]:
        assert client.post(AUTH + "/register", json=ACCOUNT, headers=headers).status_code == 403
    app.state.settings.app_env = "production"
    response = client.post(
        AUTH + "/register", json=ACCOUNT, headers={"Origin": "http://localhost:3000"}
    )
    assert response.status_code == 201
    assert "secure" in response.headers["set-cookie"].lower()
