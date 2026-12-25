from dataclasses import dataclass, replace
from decimal import Decimal

from backend.shared import InvalidInput

from .targets import ExerciseTargets


@dataclass(frozen=True, slots=True)
class Progression:
    weeks: int
    increment: Decimal
    deload: bool

    def __post_init__(self) -> None:
        self._validate_increment()
        self._validate_deload()

    def targets(self, source: ExerciseTargets, *, main: bool, week: int) -> ExerciseTargets:
        if self.deload and week == self.weeks:
            return replace(
                source,
                week=week,
                sets=max(1, source.sets - 1),
                target_rpe=Decimal(6 if main else 7),
            )
        target_rpe = min(
            Decimal(9 if main else 10), source.target_rpe + self.increment * (week - 1)
        )
        return replace(source, week=week, target_rpe=target_rpe)

    def _validate_increment(self) -> None:
        if self.increment not in (Decimal("0.5"), Decimal(1)):
            raise InvalidInput("Progression increment must be 0.5 or 1")

    def _validate_deload(self) -> None:
        if self.deload and self.weeks < 2:
            raise InvalidInput("Deload requires at least two weeks")
