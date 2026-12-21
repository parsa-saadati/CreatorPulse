from datetime import UTC, datetime, timedelta
from uuid import UUID, uuid4

from sqlalchemy import select

from app.models import AuditLog, Campaign

PATH = "/api/v1/campaigns"
DEMO = "/api/v1/auth/demo-login"
FUTURE = (datetime.now(UTC) + timedelta(days=14)).isoformat()
PAST = (datetime.now(UTC) - timedelta(days=1)).isoformat()
DRAFT = {
    "title": "Winter launch",
    "brief": "Film the backpack on a day hike.",
    "budget_cap": "500.00",
    "base_rate": "10.00",
    "cpm_rate": "2.50",
    "payout_model": "tiered_cpm",
    "min_views_threshold": 1000,
    "deadline": FUTURE,
}


def create(client, **extra):
    result = client.post(PATH, json={**DRAFT, **extra})
    assert result.status_code == 201, result.text
    return result.json()


def test_visibility_and_ownership(client, signup):
    assert client.get(PATH).status_code == 401
    assert client.post(PATH, json=DRAFT).status_code == 401
    first = signup("branda")
    assert client.get(PATH).json() == []
    draft = create(client)
    assert draft["brand_id"] == first["id"] and draft["status"] == "draft"
    assert draft["spent_amount"] == "0.00"
    item = PATH + "/" + draft["id"]
    assert client.get(item).json() == draft
    active = client.patch(item, json={"status": "active", "title": "New title"}).json()
    assert active["title"] == "New title"
    private = PATH + "/" + create(client)["id"]
    signup("brandb")
    assert client.get(PATH).json() == []
    assert client.get(item).status_code == 404
    assert client.patch(item, json={"title": "Stolen"}).status_code == 404
    assert client.get(PATH + "/" + str(uuid4())).status_code == 404
    signup("creator", "creator")
    assert client.post(PATH, json=DRAFT).status_code == 403
    assert client.patch(item, json={"status": "paused"}).status_code == 403
    assert client.get(private).status_code == 404
    del active["spent_amount"]
    assert client.get(PATH).json() == [active]
    assert client.get(item).json() == active


def test_transitions_and_audit(client, signup, db):
    signup("owner")
    item = PATH + "/" + create(client, deadline=PAST)["id"]
    for target in ["paused", "completed", "active"]:
        assert client.patch(item, json={"status": target}).status_code == 409
    opened = client.patch(
        item, json={"status": "active", "deadline": FUTURE, "budget_cap": "200.00"}
    )
    assert opened.status_code == 200
    assert opened.json()["budget_cap"] == "200.00"
    assert client.patch(item, json={"status": "draft"}).status_code == 409
    for target in ["paused", "active", "completed"]:
        assert client.patch(item, json={"status": target}).json()["status"] == target
    for patch in [{"title": "closed"}, {"status": "active"}]:
        assert client.patch(item, json=patch).status_code == 409
    changes = db.scalars(select(AuditLog).where(AuditLog.entity_type == "campaign")).all()
    assert len(changes) == 5


def test_seeded_rules(client, seeded, signup):
    client.post(DEMO, json={"role": "brand_admin"})
    rows = client.get(PATH).json()
    assert len(rows) == 4
    paused = next(c for c in rows if c["status"] == "paused")
    url = PATH + "/" + paused["id"]
    for update in [
        {"base_rate": "15.00"},
        {"min_views_threshold": 0},
        {"budget_cap": "400.00"},
        {"cpm_rate": "0.00", "payout_model": "fixed"},
        {"status": "completed"},
    ]:
        assert client.patch(url, json=update).status_code == 409
    assert client.patch(url, json={"budget_cap": "600.00"}).status_code == 200
    client.post(DEMO, json={"role": "creator"})
    public = client.get(PATH).json()
    assert len(public) == 2
    assert all(c["status"] == "active" and "spent_amount" not in c for c in public)
    # A participant can still read this specific paused campaign.
    assert client.get(url).json()["status"] == "paused"
    assert "spent_amount" not in client.get(url).json()
    signup("another", "creator")
    assert client.get(url).status_code == 404


def test_expiry_hides_campaign(client, signup, db):
    signup("owner")
    draft = create(client)
    item = PATH + "/" + draft["id"]
    assert client.patch(item, json={"status": "active"}).status_code == 200
    campaign = db.get(Campaign, UUID(draft["id"]))
    campaign.deadline = datetime.now(UTC) - timedelta(seconds=10)
    db.commit()
    signup("viewer", "creator")
    assert client.get(PATH).json() == []
    assert client.get(item).status_code == 404


def test_campaign_validation_and_rollback(client, signup):
    signup("brand")
    item = PATH + "/" + create(client)["id"]
    for invalid in [
        {"title": " "},
        {"brief": None},
        {"deadline": "2028-02-01T10:00:00"},
        {"deadline": 1710000000},
        {"budget_cap": "-1.00"},
        {"budget_cap": "0.00"},
        {"budget_cap": "1.001"},
        {"budget_cap": "100000000000000.00"},
        {"cpm_rate": 2.5},
        {"base_rate": "NaN"},
        {"payout_model": "fixed"},
        {"min_views_threshold": True},
        {"min_views_threshold": -1},
        {"min_views_threshold": 2147483648},
        {"spent_amount": "10.00"},
        {"brand_id": str(uuid4())},
    ]:
        assert client.post(PATH, json={**DRAFT, **invalid}).status_code == 422, invalid
        assert client.patch(item, json=invalid).status_code == 422, invalid
    assert client.patch(item, json={}).status_code == 422
    assert client.get(item).json()["budget_cap"] == "500.00"
    assert client.post(PATH, json={**DRAFT, "status": "active"}).status_code == 422
    assert client.patch(item, json={"payout_model": "fixed", "cpm_rate": "0.00"}).status_code == 200
    assert client.patch(item, json={"cpm_rate": "1.00"}).status_code == 422
    assert client.get(item).json()["cpm_rate"] == "0.00"
