from decimal import ROUND_CEILING, ROUND_HALF_UP, Decimal

from backend.features.effort.domain import validate_rpe
from backend.features.users.domain import Preferences


def e1rm(*, weight_kg: Decimal, reps: int, rpe: Decimal, preferences: Preferences) -> Decimal:
    validate_rpe(rpe)
    estimate = preferences.from_kg(weight_kg) * (1 + (Decimal(reps) + 10 - rpe) / 30)
    rounded = (estimate / preferences.rounding_step).to_integral_value(rounding=ROUND_CEILING)
    return preferences.to_kg(rounded * preferences.rounding_step)


def backoff(*, maximum_kg: Decimal, reps: int, rpe: Decimal, preferences: Preferences) -> Decimal:
    validate_rpe(rpe)
    weight = preferences.from_kg(maximum_kg) / (1 + (Decimal(reps) + 10 - rpe) / 30)
    rounded = (weight / preferences.rounding_step).to_integral_value(rounding=ROUND_HALF_UP)
    return preferences.to_kg(rounded * preferences.rounding_step)
