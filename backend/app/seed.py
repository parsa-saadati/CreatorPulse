"""Create a single demo dataset. Repeated runs preserve all subsequent edits."""

import secrets
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from uuid import UUID

from argon2 import PasswordHasher
from sqlalchemy import select, text
from sqlalchemy.orm import Session

from app.db import Settings, make_engine
from app.models import AuditLog, Campaign, Payout, Submission, User

SEED_ID = UUID("eead5a0c-6eaa-43e9-a2e6-6d413174eee1")


def seed(db: Session) -> None:
    db.execute(text("SELECT pg_advisory_xact_lock(245823031)"))
    if db.get(AuditLog, SEED_ID):
        return
    if db.scalar(select(User.id).where(User.is_demo)):
        raise RuntimeError(
            "Existing demo accounts without a seed record. Check data before seeding."
        )

    now = datetime.now(UTC)
    hasher = PasswordHasher()
    brand, creator = [
        User(
            email=f"{role}@demo.creatorpulse.invalid",
            full_name=name,
            role=role,
            is_demo=True,
            password_hash=hasher.hash(secrets.token_urlsafe(32)),
            created_at=now - timedelta(days=16),
        )
        for role, name in [("brand_admin", "Northline Studio"), ("creator", "Kai Lee")]
    ]
    db.add_all([brand, creator])
    db.flush()
    db.add(
        AuditLog(
            id=SEED_ID,
            actor_id=brand.id,
            entity_type="user",
            entity_id=creator.id,
            action="demo.seeded",
            details={"version": 1},
        )
    )

    # Approved examples are fixed snapshots, independent of the future payout engine.
    campaigns = [
        (
            "Trail kit",
            "Pack for a day hike and show how the rain cover fits.",
            "active",
            ["submitted", "changes_requested", "approved", "rejected"],
        ),
        (
            "Morning pour",
            "Film a quiet brewing routine with the travel mug.",
            "active",
            ["submitted", "approved", "submitted"],
        ),
        (
            "Studio lights",
            "Show a desk setup before and after switching on the lamp.",
            "paused",
            ["changes_requested", "approved", "rejected"],
        ),
        ("Winter layers", "Compare three outfits for a cold commute.", "draft", []),
    ]
    feedback = {"changes_requested": "Please add captions.", "rejected": "Product not visible."}
    for i, (title, brief, status, states) in enumerate(campaigns):
        fixed = i % 2 == 1
        amount = Decimal("45.00" if fixed else "16.25")
        campaign = Campaign(
            brand_id=brand.id,
            title=title,
            brief=brief,
            status=status,
            budget_cap=Decimal("500.00"),
            spent_amount=amount * states.count("approved"),
            payout_model="fixed" if fixed else "tiered_cpm",
            base_rate=Decimal("45.00" if fixed else "10.00"),
            cpm_rate=Decimal("0.00" if fixed else "2.50"),
            min_views_threshold=0 if fixed else 1000,
            deadline=now + timedelta(days=21 + i),
            created_at=now - timedelta(days=14 - i),
        )
        db.add(campaign)
        db.flush()
        for j, state in enumerate(states):
            created = now - timedelta(days=8 - j, hours=i)
            reviewed = None if state == "submitted" else created + timedelta(hours=6)
            sub = Submission(
                campaign_id=campaign.id,
                creator_id=creator.id,
                status=state,
                video_url=f"https://www.youtube.com/watch?v=cpDemoVid{i}{j}",
                platform="youtube",
                reported_views=2500 if state == "approved" else 700 + 410 * j,
                created_at=created,
                reviewed_at=reviewed,
                review_feedback=feedback.get(state),
            )
            db.add(sub)
            db.flush()
            if state == "approved":
                db.add(
                    Payout(
                        submission_id=sub.id,
                        creator_id=creator.id,
                        calculated_amount=amount,
                        status="paid" if fixed else "pending",
                        created_at=reviewed,
                        paid_at=now if fixed else None,
                        formula_snapshot={
                            "version": "v1",
                            "currency": "USD",
                            "payout_model": campaign.payout_model,
                            "base_rate": str(campaign.base_rate),
                            "cpm_rate": str(campaign.cpm_rate),
                            "min_views_threshold": campaign.min_views_threshold,
                            "reported_views": sub.reported_views,
                        },
                    )
                )
                db.add(
                    AuditLog(
                        actor_id=brand.id,
                        entity_type="submission",
                        entity_id=sub.id,
                        action="submission.approved",
                        created_at=reviewed,
                        details={"amount": str(amount)},
                    )
                )


def main() -> None:
    settings = Settings()
    if not settings.demo_enabled:
        print("Demo disabled. Skipping seed.")
        return
    engine = make_engine(settings)
    try:
        with Session(engine) as db, db.begin():
            seed(db)
    finally:
        engine.dispose()


if __name__ == "__main__":
    main()
