from backend.features.effort.domain import rpe_to_effort
from backend.features.plans.application import NextTraining, PlanCalendar
from backend.features.plans.domain import ExerciseTargets, Plan
from backend.features.users.domain import EffortScale, Preferences

from .schemas import (
    DayResponse,
    NextTrainingResponse,
    PlanCalendarResponse,
    PlanListResponse,
    PlanResponse,
    PrescriptionResponse,
    ScheduledTrainingResponse,
    SlotResponse,
)


def prescription_response(
    targets: ExerciseTargets, preferences: Preferences
) -> PrescriptionResponse:
    return PrescriptionResponse(
        week=targets.week,
        sets=targets.sets,
        reps=targets.reps,
        target_rpe=targets.target_rpe,
        target_effort=rpe_to_effort(
            targets.target_rpe, rir=preferences.effort_scale == EffortScale.RIR
        ),
        note=targets.note,
    )


def to_response(plan: Plan, preferences: Preferences) -> PlanResponse:
    return PlanResponse(
        id=plan.id,
        title=plan.title,
        start_date=plan.start_date,
        weeks=plan.weeks,
        status=plan.status,
        recommendations=plan.recommendations,
        revision=plan.revision,
        ended_on=plan.ended_on,
        progression_increment=plan.progression_increment,
        deload=plan.deload,
        days=[
            DayResponse(
                id=day.id,
                name=day.name,
                weekday=day.weekday,
                slots=[
                    SlotResponse(
                        id=exercise.id,
                        exercise_id=exercise.exercise_id,
                        exercise_name=exercise.exercise_name,
                        catalog_key=exercise.catalog_key,
                        category=exercise.category,
                        main=exercise.main,
                        rest_seconds=exercise.rest_seconds,
                        prescriptions=[
                            prescription_response(item, preferences)
                            for item in exercise.weekly_targets
                        ],
                    )
                    for exercise in day.exercises
                ],
            )
            for day in plan.days
        ],
    )


def to_calendar_response(calendar: PlanCalendar, preferences: Preferences) -> PlanCalendarResponse:
    return PlanCalendarResponse(
        plan=to_response(calendar.plan, preferences),
        occurrences=[
            ScheduledTrainingResponse.model_validate(item, from_attributes=True)
            for item in calendar.occurrences
        ],
    )


def to_list_response(plans: list[Plan], preferences: Preferences) -> PlanListResponse:
    return PlanListResponse(items=[to_response(plan, preferences) for plan in plans])


def to_next_response(training: NextTraining | None) -> NextTrainingResponse:
    if training is None:
        return NextTrainingResponse()
    return NextTrainingResponse(
        plan_id=training.plan_id,
        day_id=training.day_id,
        week=training.week,
        scheduled_date=training.scheduled_date,
        running_training_session_id=training.running_training_session_id,
    )
