import pytest
from sqlalchemy import select, text
from sqlalchemy.exc import IntegrityError

from app.models import AuditLog

PAYOUTS = "/api/v1/payouts"
APPROVE = {"status": "approved"}


def upload(client, creator, path, views=2500):
    video = {
        "platform": "youtube",
        "video_url": "https://www.youtube.com/watch?v=example1234",
        "reported_views": views,
    }
    result = client.post(path + "/submissions", json=video, headers=creator)
    assert result.status_code == 201, result.text
    return "/api/v1/submissions/" + result.json()["id"] + "/review"


def test_approval_and_settlement(client, workflow, db):
    brand, creator, path = workflow
    review = upload(client, creator, path)
    first = client.patch(review, headers=brand, json=APPROVE)
    assert first.status_code == 200, first.text
    assert first.json()["status"] == "approved"
    assert client.patch(review, headers=brand, json=APPROVE).json() == first.json()
    reject = {"status": "rejected", "review_feedback": "Too late."}
    assert client.patch(review, headers=brand, json=reject).status_code == 409
    assert client.get(path, headers=brand).json()["spent_amount"] == "16.25"
    [payout] = client.get(PAYOUTS, headers=brand).json()
    assert payout["status"] == "pending" and payout["paid_at"] is None
    assert payout["calculated_amount"] == "16.25"
    assert payout["submission_id"] == first.json()["id"]
    assert payout["creator_id"] == first.json()["creator_id"]
    assert payout["created_at"] == first.json()["reviewed_at"]
    assert payout["formula_snapshot"] == {
        "version": "v1",
        "currency": "USD",
        "base_rate": "10.00",
        "cpm_rate": "2.50",
        "min_views_threshold": 1000,
        "payout_model": "tiered_cpm",
        "reported_views": 2500,
    }
    assert client.get(PAYOUTS, headers=creator).json() == [payout]
    assert client.patch(path, headers=brand, json={"status": "completed"}).status_code == 200
    mark = f"{PAYOUTS}/{payout['id']}/mark-paid"
    paid = client.patch(mark, headers=brand).json()
    assert paid["status"] == "paid" and paid["paid_at"]
    assert client.patch(mark, headers=brand).json() == paid
    assert client.get(PAYOUTS, headers=creator).json() == [paid]
    assert client.get(path, headers=brand).json()["spent_amount"] == "16.25"
    approval = db.scalars(select(AuditLog).where(AuditLog.action == "submission.approved")).one()
    assert approval.details["payout_id"] == payout["id"]
    payment = db.scalars(select(AuditLog).where(AuditLog.action == "payout.paid")).one()
    assert str(payment.entity_id) == payout["id"]


def test_payout_permissions(client, workflow, signup):
    brand, creator, path = workflow
    review = upload(client, creator, path)
    assert client.get(PAYOUTS).status_code == 401
    assert client.patch(review, json=APPROVE).status_code == 401
    assert client.patch(review, json=APPROVE, headers=creator).status_code == 403
    signup("unrelated")
    assert client.patch(review, json=APPROVE).status_code == 404
    assert client.patch(review, json=APPROVE, headers=brand).status_code == 200
    [payout] = client.get(PAYOUTS, headers=creator).json()
    mark = f"{PAYOUTS}/{payout['id']}/mark-paid"
    assert client.get(PAYOUTS).json() == []
    assert client.patch(mark).status_code == 404
    signup("different", "creator")
    assert client.get(PAYOUTS).json() == []
    assert client.patch(mark, headers=creator).status_code == 403
    client.cookies.clear()
    assert client.patch(mark).status_code == 401
    assert client.get(PAYOUTS, headers=brand).json() == [payout]


def test_insufficient_budget_and_retry(client, workflow):
    brand, creator, path = workflow
    assert client.patch(path, headers=brand, json={"budget_cap": "16.24"}).status_code == 200
    review = upload(client, creator, path)
    conflict = client.patch(review, headers=brand, json=APPROVE)
    assert conflict.status_code == 409 and conflict.json()["code"] == "insufficient_budget"
    assert client.get(PAYOUTS, headers=brand).json() == []
    assert client.get(path, headers=brand).json()["spent_amount"] == "0.00"
    [original] = client.get("/api/v1/submissions", headers=creator).json()
    assert original["status"] == "submitted" and original["reviewed_at"] is None
    assert client.patch(path, headers=brand, json={"budget_cap": "16.25"}).status_code == 200
    assert client.patch(review, headers=brand, json=APPROVE).status_code == 200
    assert client.get(path, headers=brand).json()["spent_amount"] == "16.25"
    zero = upload(client, creator, path, views=999)
    approved = client.patch(zero, headers=brand, json=APPROVE).json()
    records = client.get(PAYOUTS, headers=creator).json()
    assert len(records) == 2
    payout = next(p for p in records if p["submission_id"] == approved["id"])
    assert payout["calculated_amount"] == "0.00" and payout["status"] == "paid"
    assert payout["paid_at"] == approved["reviewed_at"]
    assert client.get(path, headers=brand).json()["spent_amount"] == "16.25"


def test_approval_rollback_on_failed_audit(client, workflow, db):
    brand, creator, path = workflow
    review = upload(client, creator, path)
    # PostgreSQL must reject the audit INSERT after the payout and budget flush.
    db.execute(
        text(
            "ALTER TABLE audit_logs ADD CONSTRAINT fail_approval "
            "CHECK (action <> 'submission.approved')"
        )
    )
    db.commit()
    with pytest.raises(IntegrityError, match="fail_approval"):
        client.patch(review, headers=brand, json=APPROVE)
    assert client.get(PAYOUTS, headers=brand).json() == []
    assert client.get(path, headers=brand).json()["spent_amount"] == "0.00"
    [sub] = client.get("/api/v1/submissions", headers=creator).json()
    assert sub["status"] == "submitted" and sub["reviewed_at"] is None
    assert db.scalar(select(AuditLog).where(AuditLog.action == "submission.approved")) is None
    db.execute(text("ALTER TABLE audit_logs DROP CONSTRAINT fail_approval"))
    db.commit()
    assert client.patch(review, headers=brand, json=APPROVE).status_code == 200


def test_seed_payouts(client, seeded):
    for role in ["creator", "brand_admin"]:
        client.post("/api/v1/auth/demo-login", json={"role": role})
        payouts = client.get(PAYOUTS).json()
        assert len(payouts) == 3
        assert sorted(p["calculated_amount"] for p in payouts) == ["16.25", "16.25", "45.00"]
