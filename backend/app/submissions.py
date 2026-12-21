from datetime import UTC, datetime
from typing import Annotated, Literal, Self
from urllib.parse import urlsplit
from uuid import UUID

from fastapi import APIRouter
from pydantic import BaseModel, Field, StringConstraints, model_validator
from sqlalchemy import select

from app.auth import Brand, Creator, CurrentUser
from app.campaigns import visible_to_creator
from app.db import DB
from app.errors import conflict, not_found
from app.models import AuditLog, Campaign, Submission, User
from app.payouts import reserve_payout

router = APIRouter(tags=["Submissions"])
HOSTS = {
    "youtube": {"youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be"},
    "instagram": {"instagram.com", "www.instagram.com", "m.instagram.com"},
    "tiktok": {"tiktok.com", "www.tiktok.com", "m.tiktok.com", "vm.tiktok.com", "vt.tiktok.com"},
}
Platform = Literal["instagram", "youtube", "tiktok"]
Message = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=1, max_length=4000, pattern=r"^[^\x00]+$"),
]


class Submit(BaseModel, extra="forbid"):
    video_url: str = Field(max_length=2048, pattern=r"^https://[^\s\\\x00-\x1f\x7f]+$")
    platform: Platform
    reported_views: int = Field(strict=True, ge=0, le=2147483647)
    notes: Message | None = None

    @model_validator(mode="after")
    def check_platform(self) -> Self:
        url = urlsplit(self.video_url)
        if (
            url.hostname not in HOSTS[self.platform]
            or url.username is not None
            or url.port not in (None, 443)
            or not url.path.strip("/")
        ):
            raise ValueError("Use an HTTPS video URL from the selected platform")
        return self


class Feedback(BaseModel, extra="forbid"):
    status: Literal["changes_requested", "rejected"]
    review_feedback: Message


class Approval(BaseModel, extra="forbid"):
    status: Literal["approved"]


class SubmissionView(BaseModel, from_attributes=True):
    id: UUID
    campaign_id: UUID
    creator_id: UUID
    video_url: str
    platform: Platform
    reported_views: int
    notes: str | None
    status: Literal["submitted", "changes_requested", "approved", "rejected"]
    review_feedback: str | None
    reviewed_at: datetime | None
    created_at: datetime


def record(db: DB, actor: User, sub: Submission, action: str, details: dict) -> None:
    db.add(
        AuditLog(
            actor_id=actor.id,
            action=f"submission.{action}",
            entity_type="submission",
            entity_id=sub.id,
            details=details,
            created_at=datetime.now(UTC),
        )
    )


@router.post("/campaigns/{id}/submissions", status_code=201, response_model=SubmissionView)
def submit(id: UUID, body: Submit, user: Creator, db: DB):
    # Serialize with campaign edits, including a pause or a change to the initial terms.
    campaign = db.scalar(
        select(Campaign).where(Campaign.id == id, visible_to_creator(user.id)).with_for_update()
    )
    if not campaign:
        raise not_found()
    if campaign.status != "active" or campaign.deadline <= datetime.now(UTC):
        raise conflict("This campaign is not accepting new submissions.")
    sub = Submission(campaign_id=id, creator_id=user.id, **body.model_dump())
    db.add(sub)
    db.flush()
    record(db, user, sub, "submitted", body.model_dump())
    db.commit()
    return sub


@router.get("/submissions", response_model=list[SubmissionView])
def submissions(user: CurrentUser, db: DB):
    query = select(Submission)
    if user.role == "brand_admin":
        query = query.join(Campaign).where(Campaign.brand_id == user.id)
    else:
        query = query.where(Submission.creator_id == user.id)
    return db.scalars(query.order_by(Submission.created_at.desc(), Submission.id)).all()


def lock_for_review(db: DB, id: UUID, user: User) -> tuple[Campaign, Submission]:
    # All writers needing both rows lock the campaign first. Fetch the submission
    # only after acquiring that lock so a waiting transaction sees the latest version.
    scope = (
        Campaign.brand_id == user.id
        if user.role == "brand_admin"
        else Submission.creator_id == user.id
    )
    campaign = db.scalar(
        select(Campaign)
        .join(Submission)
        .where(Submission.id == id, scope)
        .with_for_update(of=Campaign)
    )
    if not campaign:
        raise not_found()
    sub = db.scalar(
        select(Submission)
        .where(Submission.id == id, Submission.campaign_id == campaign.id)
        .with_for_update()
    )
    if not sub:
        raise not_found()
    return campaign, sub


@router.patch("/submissions/{id}/resubmit", response_model=SubmissionView)
def resubmit(id: UUID, body: Submit, user: Creator, db: DB):
    _, sub = lock_for_review(db, id, user)
    if sub.status != "changes_requested":
        raise conflict("Only submissions with requested changes can be replaced.")
    previous = SubmissionView.model_validate(sub).model_dump(mode="json")
    for name, value in body.model_dump().items():
        setattr(sub, name, value)
    sub.status = "submitted"
    sub.review_feedback = None
    sub.reviewed_at = None
    record(db, user, sub, "resubmitted", {"previous": previous, "replacement": body.model_dump()})
    db.commit()
    return sub


@router.patch("/submissions/{id}/review", response_model=SubmissionView)
def review(id: UUID, body: Approval | Feedback, user: Brand, db: DB):
    campaign, sub = lock_for_review(db, id, user)
    if sub.status == "approved" and body.status == "approved":
        return sub
    if sub.status != "submitted":
        raise conflict("Only submitted videos can be reviewed.")
    now = datetime.now(UTC)
    details = body.model_dump()
    if isinstance(body, Approval):
        payout = reserve_payout(db, campaign, sub, now)
        details.update(
            payout_id=str(payout.id),
            amount=str(payout.calculated_amount),
            payout_status=payout.status,
        )
    else:
        sub.review_feedback = body.review_feedback
    sub.status = body.status
    sub.reviewed_at = now
    record(db, user, sub, body.status, details)
    db.commit()
    return sub
