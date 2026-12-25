from backend.features.effort.domain import rpe_to_effort
from backend.features.exercises.domain import CategoryDefaults, Exercise
from backend.features.users.domain import EffortScale, Preferences

from .schemas import CategoryDefaultsResponse, ExerciseListResponse, ExerciseResponse


def to_defaults_response(
    defaults: CategoryDefaults, preferences: Preferences
) -> CategoryDefaultsResponse:
    return CategoryDefaultsResponse(
        category=defaults.category,
        rest_seconds=defaults.rest_seconds,
        sets=defaults.sets,
        reps=defaults.reps,
        target_rpe=defaults.target_rpe,
        target_effort=rpe_to_effort(
            defaults.target_rpe, rir=preferences.effort_scale == EffortScale.RIR
        ),
    )


def to_response(exercise: Exercise) -> ExerciseResponse:
    return ExerciseResponse(
        id=exercise.id,
        name=exercise.name,
        catalog_key=exercise.catalog_key,
        category=exercise.category,
        main=exercise.main,
        archived=exercise.archived,
    )


def to_list_response(exercises: list[Exercise]) -> ExerciseListResponse:
    items = [to_response(exercise) for exercise in exercises]
    return ExerciseListResponse(items=items)
