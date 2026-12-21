import pytest
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError

from app.models import AuditLog, Campaign, Payout, Submission, User
from app.seed import seed


def test_repeat_seed_preserves_data(db, seeded):
    campaign = db.scalar(select(Campaign).limit(1))
    campaign.title = "Edited title"
    db.commit()
    seed(db)
    db.commit()
    assert db.get(Campaign, campaign.id).title == "Edited title"
    assert [
        db.scalar(select(func.count()).select_from(m))
        for m in (User, Campaign, Submission, Payout, AuditLog)
    ] == [2, 4, 10, 3, 4]
    assert db.scalar(select(func.sum(Campaign.spent_amount))) == db.scalar(
        select(func.sum(Payout.calculated_amount))
    )
    with pytest.raises(IntegrityError):
        campaign.spent_amount = campaign.budget_cap + 1
        db.flush()
    db.rollback()


def test_one_payout_per_submission(db, seeded):
    first = db.scalar(select(Payout).limit(1))
    with pytest.raises(IntegrityError):
        db.add(
            Payout(
                submission_id=first.submission_id,
                creator_id=first.creator_id,
                calculated_amount=first.calculated_amount,
                formula_snapshot=first.formula_snapshot,
            )
        )
        db.flush()
    db.rollback()
