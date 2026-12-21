from unittest.mock import patch

from fastapi.testclient import TestClient
from sqlalchemy.exc import SQLAlchemyError

from app.main import app


def test_postgres_ready():
    with TestClient(app) as client:
        result = client.get("/api/v1/health")
        assert result.status_code == 200
        assert result.json() == {"status": "ok", "database": "connected"}
        assert result.headers["cache-control"] == "no-store"


def test_postgres_unavailable(monkeypatch):
    monkeypatch.setenv("POSTGRES_PASSWORD", "test")
    with (
        TestClient(app) as client,
        patch.object(app.state.engine, "connect", side_effect=SQLAlchemyError("private details")),
    ):
        result = client.get("/api/v1/health")
        assert result.status_code == 503
        assert result.json() == {"status": "unavailable", "database": "unavailable"}
