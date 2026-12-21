from datetime import UTC, datetime, timedelta
from uuid import uuid4

import pytest
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.orm import Session
from sqlalchemy.schema import CreateSchema, DropSchema

from alembic import command
from app.db import get_db
from app.main import app
from app.seed import seed


def migrate_schema(conn, schema):
    conn.execute(CreateSchema(schema))
    conn.exec_driver_sql(f"SET LOCAL search_path TO {schema}")
    config = Config("alembic.ini")
    config.attributes["connection"] = conn
    command.upgrade(config, "head")


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setenv("DEMO_ENABLED", "true")
    monkeypatch.setenv("APP_ENV", "development")
    with TestClient(app) as client, app.state.engine.connect() as conn:
        # Use a private transactional namespace, never truncate development data.
        transaction = conn.begin()
        schema = "test_" + uuid4().hex
        migrate_schema(conn, schema)

        def test_session():
            with Session(
                conn, join_transaction_mode="create_savepoint", expire_on_commit=False
            ) as db:
                yield db

        app.dependency_overrides[get_db] = test_session
        try:
            yield client
        finally:
            app.dependency_overrides.pop(get_db)
            transaction.rollback()


@pytest.fixture
def db(client):
    yield from app.dependency_overrides[get_db]()


@pytest.fixture
def seeded(db):
    seed(db)
    db.commit()


@pytest.fixture
def signup(client):
    def create(name, role="brand_admin"):
        result = client.post(
            "/api/v1/auth/register",
            json={
                "role": role,
                "full_name": name,
                "password": "example-password",
                "email": f"{name}@example.org",
            },
        )
        assert result.status_code == 201, result.text
        return result.json()

    return create


def setup_campaign(client, **overrides):
    def account(role):
        result = client.post(
            "/api/v1/auth/register",
            json={
                "role": role,
                "email": f"{role}@example.org",
                "full_name": role,
                "password": "example-password",
            },
        )
        assert result.status_code == 201, result.text
        header = {"Cookie": "cp_session=" + client.cookies["cp_session"]}
        client.cookies.clear()
        return header

    brand = account("brand_admin")
    creator = account("creator")
    draft = {
        "title": "Launch",
        "brief": "Show our backpack.",
        "budget_cap": "100.00",
        "payout_model": "tiered_cpm",
        "base_rate": "10.00",
        "cpm_rate": "2.50",
        "min_views_threshold": 1000,
        "deadline": (datetime.now(UTC) + timedelta(days=7)).isoformat(),
    }
    result = client.post("/api/v1/campaigns", headers=brand, json={**draft, **overrides})
    assert result.status_code == 201, result.text
    path = "/api/v1/campaigns/" + result.json()["id"]
    assert client.patch(path, headers=brand, json={"status": "active"}).status_code == 200
    return brand, creator, path


@pytest.fixture
def workflow(client):
    return setup_campaign(client)


@pytest.fixture
def parallel_workflow(monkeypatch):
    """Use separate PostgreSQL connections with real commits in an isolated schema."""
    monkeypatch.setenv("APP_ENV", "development")
    with TestClient(app) as client:
        engine = app.state.engine
        schema = "test_" + uuid4().hex
        with engine.begin() as conn:
            migrate_schema(conn, schema)

        def independent_session():
            with Session(engine, expire_on_commit=False) as db:
                db.execute(text(f"SET LOCAL search_path TO {schema}"))
                db.execute(text("SET LOCAL lock_timeout = '8s'"))
                yield db

        app.dependency_overrides[get_db] = independent_session
        try:
            yield client, engine, setup_campaign(client, budget_cap="16.25")
        finally:
            app.dependency_overrides.pop(get_db)
            with engine.begin() as conn:
                conn.execute(DropSchema(schema, cascade=True))
