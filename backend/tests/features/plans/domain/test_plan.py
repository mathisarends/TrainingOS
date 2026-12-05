from dataclasses import replace
from datetime import date
from decimal import Decimal as D
from uuid import UUID

import pytest

from backend.features.exercises.domain import Category
from backend.features.plans.domain import ExerciseTargets, Plan, PlannedExercise, TrainingDay

pytestmark = pytest.mark.unit


def test_progression_caps_effort_and_preserves_identity() -> None:
    main = PlannedExercise(
        id=UUID(int=20),
        exercise_id=UUID(int=21),
        exercise_name="Squat",
        category=Category.SQUAT,
        main=True,
        rest_seconds=180,
        weekly_targets=(ExerciseTargets(week=1, sets=3, reps=5, target_rpe=D(8)),),
    )
    accessory = replace(main, id=UUID(int=22), main=False)
    day = TrainingDay(id=UUID(int=23), name="A", weekday=0, exercises=(main, accessory))
    plan = Plan(
        id=UUID(int=10),
        user_id=UUID(int=24),
        title="Strength",
        start_date=date(2026, 10, 26),
        weeks=5,
        days=(day,),
    )
    progressed = plan.with_progression(increment=D(1), deload=True)
    assert plan.days == (day,)
    assert progressed.revision == plan.revision + 1
    first, second = progressed.days[0].exercises
    assert (first.id, second.id) == (main.id, accessory.id)
    assert [p.target_rpe for p in first.weekly_targets] == [D(8), D(9), D(9), D(9), D(6)]
    assert [p.target_rpe for p in second.weekly_targets] == [D(8), D(9), D(10), D(10), D(7)]
    assert first.weekly_targets[-1].sets == 2
