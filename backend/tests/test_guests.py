from datetime import UTC, datetime, timedelta

from sqlalchemy import select, update

from app.models import User

API = "https://testserver/api/v1/"


def test_isolated_guests(client, db, signup):
    regular = signup("regular", "creator")
    client.cookies.clear()
    client.app.state.settings.app_env = "production"

    def visit(role):
        response = client.post(API + "auth/demo-login", json={"role": role})
        assert response.status_code == 200
        assert "Secure" in response.headers["set-cookie"]
        return response.json()["id"]

    brand = visit("brand_admin")
    first = client.get(API + "campaigns").json()
    trail = next(row for row in first if row["title"] == "Trail kit")
    path = API + "campaigns/" + trail["id"]
    creator = visit("creator")
    assert client.get(path).status_code == 200
    assert visit("brand_admin") == brand
    client.cookies.clear()
    assert visit("creator") != creator
    assert client.get(path).status_code == 404
    assert (
        client.post(
            path + "/submissions",
            json={
                "video_url": "https://www.youtube.com/watch?v=cpDemoVid07",
                "platform": "youtube",
                "reported_views": 2500,
            },
        ).status_code
        == 404
    )
    assert len(client.get(API + "campaigns").json()) == 2

    db.execute(
        update(User)
        .where(User.workspace_id.is_not(None))
        .values(created_at=datetime.now(UTC) - timedelta(hours=9))
    )
    db.commit()
    assert client.get(API + "auth/me").status_code == 401
    assert visit("creator") != creator
    assert len(db.scalars(select(User)).all()) == 3
    client.post(API + "auth/logout")
    login = client.post(
        API + "auth/login", json={"email": regular["email"], "password": "example-password"}
    )
    assert login.status_code == 200
    assert client.get(API + "campaigns").json() == []
