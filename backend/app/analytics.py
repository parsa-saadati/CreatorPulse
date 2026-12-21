from decimal import ROUND_HALF_UP, Decimal
from typing import Literal

from fastapi import APIRouter
from pydantic import BaseModel
from sqlalchemy import func, select

from app.auth import CurrentUser
from app.db import DB
from app.models import Campaign, Payout, Submission

router = APIRouter(tags=["Analytics"])


class BrandReport(BaseModel):
    role: Literal["brand_admin"] = "brand_admin"
    budget_cap: str
    spent_amount: str
    remaining: str
    approved_views: int
    effective_cpm: str | None


class CreatorReport(BaseModel):
    role: Literal["creator"] = "creator"
    pending: str
    paid: str
    approval_rate: float | None


@router.get("/analytics/overview")
def overview(user: CurrentUser, db: DB) -> BrandReport | CreatorReport:
    # Separate aggregates in one statement avoid duplicating budget per video
    # and keep each report on the same database snapshot.
    if user.role == "brand_admin":
        views = (
            select(func.coalesce(func.sum(Submission.reported_views), 0))
            .join(Campaign, Campaign.id == Submission.campaign_id)
            .where(Campaign.brand_id == user.id, Submission.status == "approved")
            .correlate(None)
            .scalar_subquery()
        )
        cap, spent, total = db.execute(
            select(
                func.coalesce(func.sum(Campaign.budget_cap), 0),
                func.coalesce(func.sum(Campaign.spent_amount), 0),
                views,
            ).where(Campaign.brand_id == user.id)
        ).one()
        cpm = (
            (spent * 1000 / total).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
            if total
            else None
        )
        return BrandReport(
            budget_cap=f"{cap:.2f}",
            spent_amount=f"{spent:.2f}",
            remaining=f"{cap - spent:.2f}",
            approved_views=total,
            effective_cpm=str(cpm) if cpm is not None else None,
        )

    def earnings(status: str):
        return (
            select(func.coalesce(func.sum(Payout.calculated_amount), 0))
            .where(Payout.creator_id == user.id, Payout.status == status)
            .scalar_subquery()
        )

    pending, paid, approved, reviewed = db.execute(
        select(
            earnings("pending"),
            earnings("paid"),
            func.count().filter(Submission.status == "approved"),
            func.count(),
        ).where(Submission.creator_id == user.id, Submission.status.in_(["approved", "rejected"]))
    ).one()
    return CreatorReport(
        pending=f"{pending:.2f}",
        paid=f"{paid:.2f}",
        approval_rate=approved / reviewed if reviewed else None,
    )
