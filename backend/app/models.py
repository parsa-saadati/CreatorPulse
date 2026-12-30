from datetime import datetime
from decimal import Decimal
from typing import Any
from uuid import UUID, uuid4

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    ForeignKeyConstraint,
    Index,
    Numeric,
    String,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column

MONEY = Numeric(16, 2)
TIMESTAMP = DateTime(timezone=True)


class Base(DeclarativeBase):
    pass


class Record(Base):
    __abstract__ = True
    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    created_at: Mapped[datetime] = mapped_column(TIMESTAMP, server_default=func.now())


class User(Record):
    __tablename__ = "users"
    __table_args__ = (
        CheckConstraint("role IN ('brand_admin','creator')", name="valid_role"),
        Index(
            "one_demo_per_role",
            "role",
            unique=True,
            postgresql_where=text("is_demo AND workspace_id IS NULL"),
        ),
        UniqueConstraint("workspace_id", "role", name="workspace_role"),
        CheckConstraint("workspace_id IS NULL OR is_demo", name="guest_workspace"),
    )
    email: Mapped[str] = mapped_column(String(254), unique=True)
    full_name: Mapped[str] = mapped_column(String(120))
    password_hash: Mapped[str]
    role: Mapped[str]
    workspace_id: Mapped[UUID | None]
    is_demo: Mapped[bool] = mapped_column(server_default=text("false"))


class Campaign(Record):
    __tablename__ = "campaigns"
    __table_args__ = (
        CheckConstraint(
            "budget_cap > 0 AND spent_amount BETWEEN 0 AND budget_cap", name="valid_budget"
        ),
        CheckConstraint(
            "base_rate >= 0 AND cpm_rate >= 0 AND min_views_threshold >= 0", name="positive_terms"
        ),
        CheckConstraint(
            "payout_model = 'tiered_cpm' OR (payout_model = 'fixed' AND cpm_rate=0)",
            name="valid_payout_model",
        ),
        CheckConstraint(
            "status IN ('draft','active','paused','completed')", name="campaign_status"
        ),
        Index("campaign_discovery", "status", "deadline"),
    )
    brand_id: Mapped[UUID] = mapped_column(ForeignKey("users.id"), index=True)
    title: Mapped[str] = mapped_column(String(180))
    brief: Mapped[str]
    budget_cap: Mapped[Decimal] = mapped_column(MONEY)
    spent_amount: Mapped[Decimal] = mapped_column(MONEY, server_default="0")
    payout_model: Mapped[str]
    base_rate: Mapped[Decimal] = mapped_column(MONEY)
    cpm_rate: Mapped[Decimal] = mapped_column(MONEY)
    min_views_threshold: Mapped[int]
    status: Mapped[str] = mapped_column(server_default="draft")
    deadline: Mapped[datetime] = mapped_column(TIMESTAMP)


class Submission(Record):
    __tablename__ = "submissions"
    __table_args__ = (
        CheckConstraint("reported_views >= 0", name="nonnegative_views"),
        CheckConstraint("platform IN ('instagram','youtube','tiktok')", name="video_platform"),
        CheckConstraint(
            "status IN ('submitted','changes_requested','approved','rejected')",
            name="submission_status",
        ),
        UniqueConstraint("id", "creator_id", name="submission_creator"),
        Index("campaign_queue", "campaign_id", "status"),
    )
    campaign_id: Mapped[UUID] = mapped_column(ForeignKey("campaigns.id"))
    creator_id: Mapped[UUID] = mapped_column(ForeignKey("users.id"), index=True)
    video_url: Mapped[str]
    platform: Mapped[str]
    notes: Mapped[str | None]
    reported_views: Mapped[int]
    status: Mapped[str] = mapped_column(server_default="submitted")
    review_feedback: Mapped[str | None]
    reviewed_at: Mapped[datetime | None] = mapped_column(TIMESTAMP)


class Payout(Record):
    __tablename__ = "payouts"
    __table_args__ = (
        ForeignKeyConstraint(
            ["submission_id", "creator_id"], ["submissions.id", "submissions.creator_id"]
        ),
        CheckConstraint("calculated_amount >= 0", name="nonnegative_payout"),
        CheckConstraint(
            "(status='pending' AND paid_at IS NULL) OR (status='paid' AND paid_at IS NOT NULL)",
            name="payout_status",
        ),
    )
    submission_id: Mapped[UUID] = mapped_column(unique=True)
    creator_id: Mapped[UUID] = mapped_column(ForeignKey("users.id"), index=True)
    calculated_amount: Mapped[Decimal] = mapped_column(MONEY)
    formula_snapshot: Mapped[dict[str, Any]] = mapped_column(JSONB)
    status: Mapped[str] = mapped_column(server_default="pending")
    paid_at: Mapped[datetime | None] = mapped_column(TIMESTAMP)


class AuditLog(Record):
    __tablename__ = "audit_logs"
    __table_args__ = (Index("entity_history", "entity_type", "entity_id", "action"),)
    actor_id: Mapped[UUID] = mapped_column(ForeignKey("users.id"))
    action: Mapped[str]
    entity_type: Mapped[str]
    entity_id: Mapped[UUID]
    details: Mapped[dict[str, Any]] = mapped_column(JSONB, default=dict)
