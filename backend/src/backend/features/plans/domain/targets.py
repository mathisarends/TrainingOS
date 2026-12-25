from dataclasses import dataclass
from decimal import Decimal

from backend.features.effort.domain import validate_rpe
from backend.shared import InvalidInput


@dataclass(frozen=True, slots=True)
class ExerciseTargets:
    week: int
    sets: int
    reps: int
    target_rpe: Decimal
    note: str = ""

    def __post_init__(self) -> None:
        if not 1 <= self.week <= 104 or not 1 <= self.sets <= 100 or not 1 <= self.reps <= 100:
            raise InvalidInput("Invalid prescription bounds")
        validate_rpe(self.target_rpe)
