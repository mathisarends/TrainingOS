from decimal import Decimal

from backend.shared import InvalidInput


def validate_rpe(rpe: Decimal) -> Decimal:
    if not rpe.is_finite() or not Decimal(1) <= rpe <= Decimal(10) or rpe % Decimal("0.5"):
        raise InvalidInput("RPE must be between 1 and 10 in steps of 0.5")
    return rpe


def effort_to_rpe(value: Decimal, *, rir: bool) -> Decimal:
    return validate_rpe(Decimal(10) - value if rir else value)


def rpe_to_effort(rpe: Decimal, *, rir: bool) -> Decimal:
    return Decimal(10) - rpe if rir else rpe
