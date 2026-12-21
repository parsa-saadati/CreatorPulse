from datetime import UTC, datetime, timedelta
from uuid import UUID

import pytest
from pydantic import ValidationError
from sqlalchemy import select

from app.models import AuditLog, Campaign, Payout
from app.submissions import Submit

API = "/api/v1"
SUBS = API + "/submissions"
VIDEO = {"platform": "youtube", "video_url": "https://youtu.be/example1234", "reported_views": 2500}
CHANGE = {"status": "changes_requested", "review_feedback": "Please add subtitles."}
REJECT = {"status": "rejected", "review_feedback": "Outside the brief."}


@pytest.mark.parametrize(
    "platform,url",
    [
        ("youtube", "https://youtube.com/shorts/abcdef"),
        ("youtube", "https://www.youtube.com/watch?v=example1234"),
        ("instagram", "https://www.instagram.com/reel/example/"),
        ("tiktok", "https://www.tiktok.com/@creator/video/72123"),
        ("tiktok", "https://vm.tiktok.com/example/"),
    ],
)
def test_platform_links(platform, url):
    assert Submit(platform=platform, video_url=url, reported_views=0).video_url == url


@pytest.mark.parametrize(
    "change",
    [
        {"video_url": "https://youtube.com.fake.org/watch?v=test"},
        {"video_url": "https://example.org@youtube.com/watch?v=test"},
        {"video_url": "https://youtube.com:8383/watch?v=test"},
        {"video_url": "https://youtube.com"},
        {"video_url": "http://youtu.be/abc"},
        {"video_url": "https://youtu.be/ab cd"},
        {"platform": "instagram"},
        {"platform": "unknown"},
        {"reported_views": -1},
        {"reported_views": True},
        {"reported_views": 1.2},
        {"reported_views": 2**31},
        {"reported_views": "1000"},
        {"notes": " "},
        {"status": "approved"},
        {"creator_id": "other"},
    ],
)
def test_bad_uploads(change):
    with pytest.raises(ValidationError):
        Submit.model_validate({**VIDEO, **change})


def test_changes_and_rejection(client, workflow, db):
    brand, creator, path = workflow
    url = path + "/submissions"
    assert client.post(url, json=VIDEO).status_code == 401
    assert client.get(SUBS).status_code == 401
    assert client.post(url, json=VIDEO, headers=brand).status_code == 403
    invalid = client.post(url, json={**VIDEO, "reported_views": -1}, headers=creator)
    assert invalid.status_code == 422
    upload = client.post(url, json=VIDEO, headers=creator)
    assert upload.status_code == 201, upload.text
    item = upload.json()
    assert item["status"] == "submitted" and item["reviewed_at"] is None
    for account in [brand, creator]:
        assert client.get(SUBS, headers=account).json() == [item]
    review = SUBS + "/" + item["id"] + "/review"
    resubmit = SUBS + "/" + item["id"] + "/resubmit"
    assert client.patch(review, headers=creator, json=CHANGE).status_code == 403
    assert client.patch(resubmit, headers=brand, json=VIDEO).status_code == 403
    assert client.patch(resubmit, headers=creator, json=VIDEO).status_code == 409
    for body in [
        {"status": "rejected"},
        {**CHANGE, "review_feedback": "  "},
        {"status": "approved", "reported_views": 42},
        {"status": "submitted"},
    ]:
        assert client.patch(review, headers=brand, json=body).status_code == 422
    changed = client.patch(review, headers=brand, json=CHANGE).json()
    assert changed["review_feedback"] == CHANGE["review_feedback"] and changed["reviewed_at"]
    assert client.get(SUBS, headers=creator).json() == [changed]
    assert client.patch(review, headers=brand, json=REJECT).status_code == 409
    assert client.patch(path, headers=brand, json={"status": "paused"}).status_code == 200
    assert client.post(url, json=VIDEO, headers=creator).status_code == 409
    updated = {**VIDEO, "reported_views": 3800, "notes": "Now with subtitles."}
    replaced = client.patch(resubmit, headers=creator, json=updated).json()
    assert replaced == {**item, **updated}
    assert client.patch(review, headers=brand, json=REJECT).json()["status"] == "rejected"
    assert client.patch(review, headers=brand, json={"status": "approved"}).status_code == 409
    assert client.patch(review, headers=brand, json=CHANGE).status_code == 409
    assert client.patch(resubmit, headers=creator, json=updated).status_code == 409
    assert db.scalar(select(Payout.id)) is None
    db.commit()
    assert client.patch(path, headers=brand, json={"status": "completed"}).status_code == 200
    log = db.scalar(select(AuditLog).where(AuditLog.action == "submission.resubmitted"))
    assert log.details == {"previous": changed, "replacement": updated}


def test_submission_ownership(client, workflow, signup):
    brand, creator, path = workflow
    sub = client.post(path + "/submissions", json=VIDEO, headers=creator).json()
    item = SUBS + "/" + sub["id"]
    signup("unrelated")
    assert client.get(SUBS).json() == []
    assert client.patch(item + "/review", json=REJECT).status_code == 404
    assert client.patch(item + "/review", headers=brand, json=CHANGE).status_code == 200
    signup("other", "creator")
    assert client.get(SUBS).json() == []
    assert client.patch(item + "/resubmit", json=VIDEO).status_code == 404


def test_expiry_only_prevents_new_submissions(client, workflow, db):
    brand, creator, path = workflow
    url = path + "/submissions"
    item = SUBS + "/" + client.post(url, json=VIDEO, headers=creator).json()["id"]
    db.get(Campaign, UUID(path.split("/")[-1])).deadline = datetime.now(UTC) - timedelta(days=1)
    db.commit()
    assert client.post(url, json=VIDEO, headers=creator).status_code == 409
    assert client.patch(item + "/review", headers=brand, json=CHANGE).status_code == 200
    assert client.patch(item + "/resubmit", headers=creator, json=VIDEO).status_code == 200
