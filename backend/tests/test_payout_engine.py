import json
from decimal import Decimal, localcontext
from pathlib import Path

import pytest

from app.payout_engine import InsufficientBudget, calculate_payout

CASES = json.loads((Path(__file__).resolve().parents[2] / "docs" / "payout-cases.json").read_text())


def inputs(case):
    values = {k: v for k, v in case.items() if k not in ("name", "expected")}
    for key in ("base_rate", "cpm_rate", "remaining"):
        values[key] = Decimal(values[key])
    return values


@pytest.mark.parametrize("case", CASES, ids=lambda case: case["name"])
def test_shared_payout_cases(case):
    expected = case["expected"]
    if "error" in expected:
        errors = {"insufficient_budget": InsufficientBudget, "invalid_input": ValueError}
        with pytest.raises(errors[expected["error"]]):
            calculate_payout(**inputs(case))
        return
    result = calculate_payout(**inputs(case))
    assert str(result.amount) == expected["amount"]
    assert result.snapshot == {
        "version": "v1",
        "currency": "USD",
        **{k: v for k, v in case.items() if k not in ("name", "expected", "remaining")},
    }


@pytest.mark.parametrize(
    "overrides",
    [
        {"payout_model": "invalid"},
        {"cpm_rate": Decimal("0.01")},
        {"base_rate": Decimal("-1")},
        {"remaining": Decimal("-0.01")},
        {"min_views_threshold": -1},
        {"reported_views": False},
        {"reported_views": 1.5},
        {"reported_views": 2**31},
        {"base_rate": Decimal("0.001")},
        {"cpm_rate": Decimal("NaN")},
        {"remaining": Decimal("Infinity")},
        {"base_rate": 1.01},
    ],
)
def test_invalid_terms(overrides):
    with pytest.raises(ValueError):
        calculate_payout(**{**inputs(CASES[0]), **overrides})


def test_threshold_fixed_and_zero_budget():
    fields = {**inputs(CASES[0]), "min_views_threshold": 1, "remaining": Decimal(0)}
    assert calculate_payout(**fields).amount == Decimal("0.00")
    with pytest.raises(InsufficientBudget):
        calculate_payout(**{**fields, "reported_views": 1})


def test_round_once_before_comparing_to_remaining():
    fields = {
        **inputs(CASES[3]),
        "cpm_rate": Decimal("0.01"),
        "reported_views": 1001,
        "remaining": Decimal("10.01"),
    }
    with localcontext() as context:
        context.prec = 3
        assert str(calculate_payout(**fields).amount) == "10.01"
    with pytest.raises(InsufficientBudget):
        calculate_payout(**{**fields, "reported_views": 1500})


def test_upper_bounds_do_not_overflow_or_cap_amount():
    fields = {
        **inputs(CASES[3]),
        "cpm_rate": Decimal("99999999999999.99"),
        "remaining": Decimal("99999999999999.99"),
        "reported_views": 2**31 - 1,
    }
    with pytest.raises(InsufficientBudget):
        calculate_payout(**fields)
