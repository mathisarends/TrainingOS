from collections import defaultdict
from dataclasses import dataclass
from datetime import date, timedelta
from decimal import Decimal
from enum import StrEnum
from zoneinfo import ZoneInfo

from backend.features.exercises.domain import Category
from backend.features.training_sessions.domain import TrainingSession


class MuscleGroup(StrEnum):
    LEGS = "legs"
    BACK = "back"
    CHEST = "chest"
    SHOULDERS = "shoulders"
    ARMS = "arms"


_MUSCLE_GROUPS = {
    Category.SQUAT: MuscleGroup.LEGS,
    Category.DEADLIFT: MuscleGroup.LEGS,
    Category.LEGS: MuscleGroup.LEGS,
    Category.BACK: MuscleGroup.BACK,
    Category.CHEST: MuscleGroup.CHEST,
    Category.BENCH: MuscleGroup.CHEST,
    Category.OVERHEAD: MuscleGroup.SHOULDERS,
    Category.SHOULDERS: MuscleGroup.SHOULDERS,
    Category.BICEPS: MuscleGroup.ARMS,
    Category.TRICEPS: MuscleGroup.ARMS,
}


@dataclass(frozen=True, slots=True)
class CategoryVolume:
    category: Category
    muscle_group: MuscleGroup
    tonnage_kg: Decimal
    sets: int


@dataclass(frozen=True, slots=True)
class MuscleGroupVolume:
    muscle_group: MuscleGroup
    tonnage_kg: Decimal


@dataclass(frozen=True, slots=True)
class WeeklyVolume:
    week_start: date
    tonnage_kg: Decimal
    change_percent: Decimal | None
    categories: tuple[CategoryVolume, ...]
    muscle_groups: tuple[MuscleGroupVolume, ...]


def weekly_volume(
    sessions: list[TrainingSession], *, start: date, through: date, zone: ZoneInfo
) -> tuple[WeeklyVolume, ...]:
    totals: dict[date, dict[Category, Decimal]] = defaultdict(lambda: defaultdict(Decimal))
    counts: dict[tuple[date, Category], int] = defaultdict(int)
    previous_start = start - timedelta(days=7)
    for session in sessions:
        day = session.started_at.astimezone(zone).date()
        if not previous_start <= day <= through:
            continue
        monday = day - timedelta(days=day.weekday())
        for slot in session.slots:
            for work_set in slot.sets:
                totals[monday][slot.category] += work_set.weight_kg * work_set.reps
                counts[monday, slot.category] += 1
    weeks = []
    previous = sum(totals.get(previous_start, {}).values(), Decimal(0))
    for offset in range(0, (through - start).days + 1, 7):
        monday = start + timedelta(days=offset)
        categories = tuple(
            CategoryVolume(category, _MUSCLE_GROUPS[category], weight, counts[monday, category])
            for category, weight in sorted(totals[monday].items())
        )
        total = sum(totals[monday].values(), Decimal(0))
        change = (total - previous) * 100 / previous if previous else None
        group_weights: dict[MuscleGroup, Decimal] = defaultdict(Decimal)
        for category in categories:
            group_weights[category.muscle_group] += category.tonnage_kg
        groups = tuple(
            MuscleGroupVolume(group, weight) for group, weight in sorted(group_weights.items())
        )
        weeks.append(WeeklyVolume(monday, total, change, categories, groups))
        previous = total
    return tuple(weeks)
