from collections import defaultdict
from dataclasses import dataclass
from datetime import date
from uuid import UUID

from backend.features.plans.domain import Plan, PlanRepository
from backend.features.training_sessions.domain import TrainingSessionRepository
from backend.shared import NotFound


@dataclass(frozen=True, slots=True)
class ScheduledTraining:
    day_id: UUID
    week: int
    scheduled_date: date
    training_session_id: UUID | None
    completed: bool
    estimated_duration_seconds: int | None


@dataclass(frozen=True, slots=True)
class PlanCalendar:
    plan: Plan
    occurrences: tuple[ScheduledTraining, ...]


class PlanCalendarQuery:
    def __init__(
        self,
        plan_repository: PlanRepository,
        training_session_repository: TrainingSessionRepository,
    ) -> None:
        self._plans = plan_repository
        self._sessions = training_session_repository

    async def __call__(self, *, user_id: UUID, plan_id: UUID) -> PlanCalendar:
        plan = await self._plans.get(user_id=user_id, plan_id=plan_id)
        if plan is None:
            raise NotFound
        sessions = await self._sessions.for_plan(user_id=user_id, plan_id=plan_id)
        by_day = {(item.week, item.day_id): item for item in sessions}
        durations: dict[UUID, list[int]] = defaultdict(list)
        occurrences = []
        for scheduled in plan.schedule():
            session = by_day.get((scheduled.week, scheduled.day.id))
            previous = durations[scheduled.day.id]
            estimate = round(sum(previous) / len(previous)) if previous else None
            occurrences.append(
                ScheduledTraining(
                    day_id=scheduled.day.id,
                    week=scheduled.week,
                    scheduled_date=scheduled.date,
                    training_session_id=session.id if session else None,
                    completed=session is not None and session.duration_seconds is not None,
                    estimated_duration_seconds=estimate,
                )
            )
            if session is not None and session.duration_seconds is not None:
                previous.append(session.duration_seconds)
        return PlanCalendar(plan=plan, occurrences=tuple(occurrences))
