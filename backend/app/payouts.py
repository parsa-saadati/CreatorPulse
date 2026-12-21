from datetime import UTC, datetime
from decimal import Decimal
from typing import Literal
from uuid import UUID

from fastapi import APIRouter
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth import Brand, CurrentUser
from app.db import DB
from app.errors import ApiError, not_found
from app.models import AuditLog, Campaign, Payout, Submission
from app.payout_engine import FormulaSnapshot, InsufficientBudget, calculate_payout

router = APIRouter(prefix="/payouts", tags=["Payouts"])


class PayoutView(BaseModel, from_attributes=True):
    id: UUID
    submission_id: UUID
    creator_id: UUID
    calculated_amount: Decimal
    formula_snapshot: FormulaSnapshot
    status: Literal["pending", "paid"]
    paid_at: datetime | None
    created_at: datetime


def reserve_payout(db: Session, campaign: Campaign, sub: Submission, now: datetime) -> Payout:
    """Caller holds both row locks and owns the enclosing review transaction."""
    try:
        result = calculate_payout(
            payout_model=campaign.payout_model,
            base_rate=campaign.base_rate,
            cpm_rate=campaign.cpm_rate,
            min_views_threshold=campaign.min_views_threshold,
            reported_views=sub.reported_views,
            remaining=campaign.budget_cap - campaign.spent_amount,
        )
    except InsufficientBudget as exc:
        raise ApiError(409, "insufficient_budget", "Remaining budget is too low.") from exc

    zero = result.amount == 0
    payout = Payout(
        submission_id=sub.id,
        creator_id=sub.creator_id,
        calculated_amount=result.amount,
        formula_snapshot=result.snapshot,
        status="paid" if zero else "pending",
        paid_at=now if zero else None,
        created_at=now,
    )
    campaign.spent_amount += result.amount
    db.add(payout)
    db.flush()
    return payout


def owned_payouts(brand_id: UUID):
    return (
        select(Payout)
        .join(Submission, Payout.submission_id == Submission.id)
        .join(Campaign, Submission.campaign_id == Campaign.id)
        .where(Campaign.brand_id == brand_id)
    )


@router.get("", response_model=list[PayoutView])
def payouts(user: CurrentUser, db: DB):
    if user.role == "brand_admin":
        query = owned_payouts(user.id)
    else:
        query = select(Payout).where(Payout.creator_id == user.id)
    return db.scalars(query.order_by(Payout.created_at.desc(), Payout.id)).all()


@router.patch("/{id}/mark-paid", response_model=PayoutView)
def mark_paid(id: UUID, user: Brand, db: DB):
    payout = db.scalar(owned_payouts(user.id).where(Payout.id == id).with_for_update(of=Payout))
    if not payout:
        raise not_found()
    if payout.status == "paid":
        return payout
    now = datetime.now(UTC)
    payout.status = "paid"
    payout.paid_at = now
    db.add(
        AuditLog(
            actor_id=user.id,
            action="payout.paid",
            entity_type="payout",
            entity_id=id,
            created_at=now,
            details={
                "amount": str(payout.calculated_amount),
                "submission_id": str(payout.submission_id),
            },
        )
    )
    db.commit()
    return payout
