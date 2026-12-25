import math
from datetime import UTC, datetime
from decimal import Decimal

from backend.features.effort.domain import rpe_to_effort
from backend.features.plans.presentation.mapper import prescription_response
from backend.features.training_sessions.application import SetFeedback, SlotGuidance
from backend.features.training_sessions.domain import TrainingSession, WorkSet, e1rm
from backend.features.users.domain import EffortScale, Preferences

from .schemas import (
    GuidanceResponse,
    SetFeedbackResponse,
    TrainingSessionListResponse,
    TrainingSessionResponse,
    TrainingSessionSlotResponse,
    WorkSetResponse,
)


def to_feedback_response(feedback: SetFeedback, preferences: Preferences) -> SetFeedbackResponse:
    return SetFeedbackResponse(
        training_session=to_response(feedback.training_session, preferences),
        work_set=_set_response(feedback.work_set, preferences),
        backoff_weight=preferences.from_kg(feedback.backoff_weight_kg),
        new_personal_record=feedback.new_personal_record,
    )


def to_response(
    training_session: TrainingSession, preferences: Preferences
) -> TrainingSessionResponse:
    now = datetime.now(UTC)
    remaining = (
        max(0, math.ceil((training_session.rest_ends_at - now).total_seconds()))
        if training_session.rest_ends_at
        else 0
    )
    slots = [
        TrainingSessionSlotResponse(
            id=slot.id,
            exercise_id=slot.exercise_id,
            exercise_name=slot.exercise_name,
            catalog_key=slot.catalog_key,
            category=slot.category,
            main=slot.main,
            rest_seconds=slot.rest_seconds,
            prescription=prescription_response(slot.prescription, preferences),
            skipped=slot.skipped,
            sets=[_set_response(item, preferences) for item in slot.sets],
        )
        for slot in training_session.slots
    ]
    return TrainingSessionResponse(
        id=training_session.id,
        plan_id=training_session.plan_id,
        plan_title=training_session.plan_title,
        day_id=training_session.day_id,
        day_name=training_session.day_name,
        week=training_session.week,
        unit=preferences.unit,
        effort_scale=preferences.effort_scale,
        started_at=training_session.started_at,
        ended_at=training_session.ended_at,
        duration_seconds=training_session.duration_seconds,
        server_now=now,
        rest_ends_at=training_session.rest_ends_at,
        rest_remaining_seconds=remaining,
        slots=slots,
    )


def to_list_response(
    training_sessions: list[TrainingSession], preferences: Preferences
) -> TrainingSessionListResponse:
    items = [to_response(training_session, preferences) for training_session in training_sessions]
    return TrainingSessionListResponse(items=items)


def to_guidance_response(guidance: SlotGuidance, preferences: Preferences) -> GuidanceResponse:
    recommended_weight = _from_optional_kg(guidance.recommended_weight_kg, preferences)
    backoff_weight = _from_optional_kg(guidance.backoff_weight_kg, preferences)
    last_sets = [_set_response(item, preferences) for item in guidance.last_sets]
    return GuidanceResponse(
        unit=preferences.unit,
        recommended_weight=recommended_weight,
        backoff_weight=backoff_weight,
        last_sets=last_sets,
        last_performed_at=guidance.last_performed_at,
    )


def _set_response(item: WorkSet, preferences: Preferences) -> WorkSetResponse:
    maximum = e1rm(weight_kg=item.weight_kg, reps=item.reps, rpe=item.rpe, preferences=preferences)
    return WorkSetResponse(
        id=item.id,
        weight=preferences.from_kg(item.weight_kg),
        reps=item.reps,
        rpe=item.rpe,
        effort=rpe_to_effort(item.rpe, rir=preferences.effort_scale == EffortScale.RIR),
        e1rm=preferences.from_kg(maximum),
        recorded_at=item.recorded_at,
    )


def _from_optional_kg(weight_kg: Decimal | None, preferences: Preferences) -> Decimal | None:
    return None if weight_kg is None else preferences.from_kg(weight_kg)
