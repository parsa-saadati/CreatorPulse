"""Run against a fresh, disposable local CI stack. Creates test accounts and a campaign."""

import secrets
import sys
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from uuid import uuid4

import httpx2


def smoke(port: int) -> None:
    origin = f"http://127.0.0.1:{port}"
    account = {
        "email": f"{uuid4().hex}@example.org",
        "full_name": "Test Owner",
        "password": secrets.token_urlsafe(),
        "role": "brand_admin",
    }
    draft = {
        "title": "Smoke campaign",
        "brief": "Show the product.",
        "budget_cap": "500.00",
        "payout_model": "fixed",
        "base_rate": "20.00",
        "cpm_rate": "0.00",
        "min_views_threshold": 0,
        "deadline": (datetime.now(UTC) + timedelta(days=1)).isoformat(),
    }
    with httpx2.Client(
        base_url=origin + "/api/v1/", headers={"Origin": origin}, trust_env=False
    ) as client:
        assert client.get("auth/me").status_code == 401
        signup = client.post("auth/register", json=account)
        assert signup.status_code == 201, signup.status_code
        assert "httponly" in signup.headers["set-cookie"].lower()
        assert client.get("auth/me").json() == signup.json()
        created = client.post("campaigns", json=draft)
        assert created.status_code == 201, created.status_code
        path = "campaigns/" + created.json()["id"]
        assert client.patch(path, json={"status": "active"}).json()["status"] == "active"
        assert client.post("auth/demo-login", json={"role": "brand_admin"}).json()["is_demo"]
        assert client.get(path).status_code == 404
        assert client.patch(path, json={"title": "other"}).status_code == 404
        assert client.post("auth/demo-login", json={"role": "creator"}).json()["role"] == "creator"
        assert client.get("auth/me").json()["role"] == "creator"
        assert "spent_amount" not in client.get(path).raise_for_status().json()
        assert created.json()["id"] in {row["id"] for row in client.get("campaigns").json()}
        assert client.post("campaigns", json=draft).status_code == 403
        video = {
            "video_url": "https://www.youtube.com/watch?v=example1234",
            "platform": "youtube",
            "reported_views": 1800,
        }
        creator_before = client.get("analytics/overview").raise_for_status().json()
        upload = client.post(path + "/submissions", json=video).raise_for_status().json()
        item = "submissions/" + upload["id"]
        assert client.post("auth/logout").status_code == 204
        assert client.get("auth/me").status_code == 401
        login = {k: account[k] for k in ("email", "password")}
        assert client.post("auth/login", json=login).json() == signup.json()
        changes = {"status": "changes_requested", "review_feedback": "Add captions."}
        assert client.patch(item + "/review", json=changes).json()["status"] == "changes_requested"
        client.post("auth/demo-login", json={"role": "creator"}).raise_for_status()
        revised = client.patch(item + "/resubmit", json={**video, "notes": "Added captions."})
        assert revised.json()["id"] == upload["id"] and revised.json()["status"] == "submitted"
        client.post("auth/login", json=login).raise_for_status()
        for _ in range(2):
            approved = client.patch(item + "/review", json={"status": "approved"})
            assert approved.json()["status"] == "approved"
        report = client.get("analytics/overview").raise_for_status().json()
        assert report == {
            "role": "brand_admin",
            "budget_cap": "500.00",
            "spent_amount": "20.00",
            "remaining": "480.00",
            "approved_views": 1800,
            "effective_cpm": "11.11",
        }
        [payout] = client.get("payouts").json()
        assert payout["calculated_amount"] == "20.00" and payout["status"] == "pending"
        mark = "payouts/" + payout["id"] + "/mark-paid"
        paid = client.patch(mark).raise_for_status().json()
        assert paid["status"] == "paid" and client.patch(mark).json() == paid
        assert client.get("analytics/overview").json() == report
        assert client.get(path).json()["spent_amount"] == "20.00"
        assert client.patch(path, json={"status": "completed"}).json()["status"] == "completed"
        client.post("auth/demo-login", json={"role": "creator"}).raise_for_status()
        assert paid in client.get("payouts").json()
        after = client.get("analytics/overview").raise_for_status().json()
        assert after["pending"] == creator_before["pending"]
        assert Decimal(after["paid"]) - Decimal(creator_before["paid"]) == 20
    print("Proxy smoke passed for authentication, campaigns, revisions, approval and payment.")


if __name__ == "__main__":
    smoke(int(sys.argv[1]))
