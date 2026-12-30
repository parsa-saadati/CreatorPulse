from datetime import UTC, datetime
from decimal import Decimal
from typing import Annotated, Literal, Self
from uuid import UUID

from fastapi import APIRouter
from pydantic import (
    AfterValidator,
    AwareDatetime,
    BaseModel,
    BeforeValidator,
    ConfigDict,
    Field,
    StringConstraints,
    model_validator,
)
from sqlalchemy import and_, func, or_, select

from app.auth import Brand, CurrentUser
from app.db import DB
from app.errors import ApiError, conflict, not_found
from app.models import AuditLog, Campaign, Submission, User

router = APIRouter(prefix="/campaigns", tags=["Campaigns"])
TRANSITIONS = {
    "draft": {"active"},
    "active": {"paused", "completed"},
    "paused": {"active", "completed"},
    "completed": set(),
}
TERMS = {"base_rate", "cpm_rate", "payout_model", "min_views_threshold"}


def parse_timestamp(value):
    if not isinstance(value, str) or "T" not in value:
        raise ValueError("Use a timestamp with a UTC offset")
    return value


def to_utc(value: datetime) -> datetime:
    try:
        return value.astimezone(UTC)
    except OverflowError as exc:
        raise ValueError("Timestamp is outside the UTC range") from exc


Deadline = Annotated[
    AwareDatetime,
    BeforeValidator(parse_timestamp),
    AfterValidator(to_utc),
]
Title = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=1, max_length=180, pattern=r"^[^\x00]+$"),
]
Brief = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=1, max_length=20000, pattern=r"^[^\x00]+$"),
]
Money = Annotated[str, Field(pattern=r"^[0-9]{1,14}[.][0-9]{2}$")]
Threshold = Annotated[int, Field(strict=True, ge=0, le=2147483647)]
Model = Literal["fixed", "tiered_cpm"]
Status = Literal["draft", "active", "paused", "completed"]


class CreateCampaign(BaseModel, extra="forbid"):
    title: Title
    brief: Brief
    budget_cap: Money
    payout_model: Model
    base_rate: Money
    cpm_rate: Money
    min_views_threshold: Threshold
    deadline: Deadline


class UpdateCampaign(BaseModel, extra="forbid"):
    title: Title | None = None
    brief: Brief | None = None
    budget_cap: Money | None = None
    payout_model: Model | None = None
    base_rate: Money | None = None
    cpm_rate: Money | None = None
    min_views_threshold: Threshold | None = None
    deadline: Deadline | None = None
    status: Status | None = None

    @model_validator(mode="after")
    def nonempty(self) -> Self:
        if not self.model_fields_set or any(
            getattr(self, k) is None for k in self.model_fields_set
        ):
            raise ValueError("Provide at least one field without nulls")
        return self


class CampaignView(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    brand_id: UUID
    title: str
    brief: str
    budget_cap: Decimal
    payout_model: Model
    base_rate: Decimal
    cpm_rate: Decimal
    min_views_threshold: int
    deadline: datetime
    status: Status
    created_at: datetime
    spent_amount: Decimal | None = None

    @classmethod
    def for_account(cls, campaign: Campaign, role: str) -> Self:
        view = cls.model_validate(campaign)
        if role != "brand_admin":
            view.spent_amount = None
        return view


def values(body: CreateCampaign | UpdateCampaign) -> dict:
    fields = body.model_dump(exclude_unset=True)
    for name in {"base_rate", "cpm_rate", "budget_cap"} & fields.keys():
        fields[name] = Decimal(fields[name])
    return fields


def validate_terms(campaign: Campaign) -> None:
    if campaign.budget_cap <= 0 or (campaign.payout_model == "fixed" and campaign.cpm_rate != 0):
        raise ApiError(422, "invalid_input", "Use a positive budget and zero CPM for fixed rates.")


def workspace(user: User):
    return Campaign.brand_id.in_(select(User.id).where(User.workspace_id == user.workspace_id))


def discoverable(user: User):
    return and_(workspace(user), Campaign.status == "active", Campaign.deadline > func.now())


def visible_to_creator(user: User):
    participated = (
        select(Submission.id)
        .where(Submission.campaign_id == Campaign.id, Submission.creator_id == user.id)
        .exists()
    )
    return or_(discoverable(user), and_(workspace(user), participated))


@router.post("", status_code=201, response_model=CampaignView)
def create_campaign(body: CreateCampaign, user: Brand, db: DB):
    campaign = Campaign(brand_id=user.id, **values(body))
    validate_terms(campaign)
    db.add(campaign)
    db.flush()
    db.add(
        AuditLog(
            actor_id=user.id,
            entity_type="campaign",
            entity_id=campaign.id,
            action="campaign.created",
            details=body.model_dump(mode="json"),
        )
    )
    db.commit()
    return CampaignView.for_account(campaign, user.role)


@router.get("", response_model=list[CampaignView], response_model_exclude_none=True)
def list_campaigns(user: CurrentUser, db: DB):
    scope = Campaign.brand_id == user.id if user.role == "brand_admin" else discoverable(user)
    rows = db.scalars(
        select(Campaign).where(scope).order_by(Campaign.created_at.desc(), Campaign.id)
    )
    return [CampaignView.for_account(row, user.role) for row in rows]


@router.get("/{id}", response_model=CampaignView, response_model_exclude_none=True)
def get_campaign(id: UUID, user: CurrentUser, db: DB):
    if user.role == "brand_admin":
        scope = Campaign.brand_id == user.id
    else:
        scope = visible_to_creator(user)
    campaign = db.scalar(select(Campaign).where(Campaign.id == id, scope))
    if not campaign:
        raise not_found()
    return CampaignView.for_account(campaign, user.role)


@router.patch("/{id}", response_model=CampaignView)
def update_campaign(id: UUID, body: UpdateCampaign, user: Brand, db: DB):
    campaign = db.scalar(
        select(Campaign).where(Campaign.id == id, Campaign.brand_id == user.id).with_for_update()
    )
    if not campaign:
        raise not_found()
    fields = values(body)
    previous = campaign.status
    target = fields.get("status", previous)
    if previous == "completed" or (previous != target and target not in TRANSITIONS[previous]):
        raise conflict("This campaign cannot enter the requested state.")
    if target == "active" and fields.get("deadline", campaign.deadline) <= datetime.now(UTC):
        raise conflict("Active campaigns require a future deadline.")

    submissions = select(Submission.id).where(Submission.campaign_id == id)
    if db.scalar(submissions.limit(1)):
        if any(fields[key] != getattr(campaign, key) for key in TERMS & fields.keys()):
            raise conflict("Payout terms are fixed after the first submission.")
        if fields.get("budget_cap", campaign.budget_cap) < campaign.budget_cap:
            raise conflict("The budget cannot decrease after the first submission.")
        if target == "completed" and db.scalar(
            submissions.where(Submission.status.in_(["submitted", "changes_requested"])).limit(1)
        ):
            raise conflict("Review all open submissions before closing the campaign.")

    for name, value in fields.items():
        setattr(campaign, name, value)
    validate_terms(campaign)
    db.add(
        AuditLog(
            actor_id=user.id,
            entity_type="campaign",
            entity_id=id,
            action="campaign.updated",
            details={
                "previous_status": previous,
                "changes": body.model_dump(mode="json", exclude_unset=True),
            },
        )
    )
    db.commit()
    return CampaignView.for_account(campaign, user.role)
