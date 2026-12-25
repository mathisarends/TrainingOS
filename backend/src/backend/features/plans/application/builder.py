from dataclasses import dataclass
from uuid import UUID, uuid4

from backend.features.exercises.domain import (
    CategoryDefaults,
    Exercise,
    ExerciseRepository,
    resolve_defaults,
)
from backend.features.plans.domain import ExerciseTargets, PlannedExercise, TrainingDay
from backend.shared import Conflict, NotFound


@dataclass(frozen=True, slots=True)
class DayDefinition:
    name: str
    weekday: int
    exercise_ids: tuple[UUID, ...] = ()


async def build_days(
    days: tuple[DayDefinition, ...], *, weeks: int, user_id: UUID, exercises: ExerciseRepository
) -> tuple[TrainingDay, ...]:
    catalog = (
        {item.id: item for item in await exercises.list(user_id=user_id)}
        if any(day.exercise_ids for day in days)
        else {}
    )
    defaults = (
        {
            item.category: item
            for item in resolve_defaults(await exercises.list_defaults(user_id=user_id))
        }
        if catalog
        else {}
    )
    result = []
    for day in days:
        slots = []
        for exercise_id in day.exercise_ids:
            exercise = catalog.get(exercise_id)
            if exercise is None:
                raise NotFound
            slots.append(plan_exercise(exercise, defaults[exercise.category], weeks=weeks))
        result.append(
            TrainingDay(id=uuid4(), name=day.name, weekday=day.weekday, exercises=tuple(slots))
        )
    return tuple(result)


def plan_exercise(
    exercise: Exercise,
    defaults: CategoryDefaults,
    *,
    weeks: int,
    rest_seconds: int | None = None,
) -> PlannedExercise:
    if exercise.archived:
        raise Conflict("Archived exercises cannot be added to plans")
    return PlannedExercise(
        id=uuid4(),
        exercise_id=exercise.id,
        exercise_name=exercise.name,
        catalog_key=exercise.catalog_key,
        category=exercise.category,
        main=exercise.main,
        rest_seconds=defaults.rest_seconds if rest_seconds is None else rest_seconds,
        weekly_targets=tuple(
            ExerciseTargets(
                week=week,
                sets=defaults.sets,
                reps=defaults.reps,
                target_rpe=defaults.target_rpe,
            )
            for week in range(1, weeks + 1)
        ),
    )
