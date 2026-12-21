"""Version 1 USD calculation. No persistence, network or web dependencies."""

from dataclasses import dataclass
from decimal import ROUND_HALF_UP, Context, Decimal, localcontext
from typing import Literal, TypedDict

CENT = Decimal("0.01")
ZERO = Decimal("0.00")
MAX_MONEY = Decimal("99999999999999.99")
MAX_VIEWS = 2_147_483_647


class InsufficientBudget(Exception):
    """The full rounded payout cannot be reserved."""


class FormulaSnapshot(TypedDict):
    version: Literal["v1"]
    currency: Literal["USD"]
    payout_model: Literal["fixed", "tiered_cpm"]
    base_rate: str
    cpm_rate: str
    min_views_threshold: int
    reported_views: int


@dataclass(frozen=True)
class Calculation:
    amount: Decimal
    snapshot: FormulaSnapshot


def calculate_payout(
    *,
    payout_model: Literal["fixed", "tiered_cpm"],
    base_rate: Decimal,
    cpm_rate: Decimal,
    min_views_threshold: int,
    reported_views: int,
    remaining: Decimal,
) -> Calculation:
    """Apply the threshold to both models. A qualifying CPM uses all reported views."""
    for count in (reported_views, min_views_threshold):
        if type(count) is not int or not 0 <= count <= MAX_VIEWS:
            raise ValueError("Expected a nonnegative 32-bit view count")
    for amount in (base_rate, cpm_rate, remaining):
        if (
            not isinstance(amount, Decimal)
            or not amount.is_finite()
            or not ZERO <= amount <= MAX_MONEY
            or amount.as_tuple().exponent < -2
        ):
            raise ValueError("Expected nonnegative USD amounts with at most two decimal places")
    if payout_model not in ("fixed", "tiered_cpm") or (payout_model == "fixed" and cpm_rate != 0):
        raise ValueError("Invalid payout model or CPM rate")

    # Keep all digits through the multiplication, independent of the caller's context.
    with localcontext(Context(prec=40, rounding=ROUND_HALF_UP)):
        base_rate = base_rate or ZERO
        cpm_rate = cpm_rate or ZERO
        amount = ZERO
        if reported_views >= min_views_threshold:
            amount = base_rate
            if payout_model == "tiered_cpm":
                amount += cpm_rate * reported_views / 1000
        amount = amount.quantize(CENT)
        if amount > remaining:
            raise InsufficientBudget
        return Calculation(
            amount,
            {
                "version": "v1",
                "currency": "USD",
                "payout_model": payout_model,
                "base_rate": format(base_rate, ".2f"),
                "cpm_rate": format(cpm_rate, ".2f"),
                "min_views_threshold": min_views_threshold,
                "reported_views": reported_views,
            },
        )
