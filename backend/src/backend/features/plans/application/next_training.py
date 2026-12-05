from dataclasses import dataclass
from datetime import date, timedelta
from uuid import UUID

from backend.features.plans.domain import PlanRepository, PlanStatus
from backend.features.training_sessions.domain import TrainingSessionRepository


@dataclass(frozen=True)
class NextTraining:
    plan_id: UUID
    day_id: UUID
    week: int
    scheduled_date: date
    running_training_session_id: UUID | None = None


class NextTrainingQuery:
    def __init__(
        self,
        plan_repository: PlanRepository,
        training_session_repository: TrainingSessionRepository,
    ) -> None:
        self._plans: PlanRepository = plan_repository
        self._training_sessions: TrainingSessionRepository = training_session_repository

    async def get(self, *, user_id: UUID) -> NextTraining | None:
        training_sessions = await self._training_sessions.list(user_id=user_id)
        running = next(
            (
                training_session
                for training_session in training_sessions
                if training_session.ended_at is None
            ),
            None,
        )
        if running:
            return NextTraining(
                plan_id=running.plan_id,
                day_id=running.day_id,
                week=running.week,
                scheduled_date=running.started_at.date(),
                running_training_session_id=running.id,
            )
        plans = await self._plans.list(user_id=user_id)
        active = next((plan for plan in plans if plan.status == PlanStatus.ACTIVE), None)
        if active is None:
            return None
        completed = {
            (training_session.day_id, training_session.week)
            for training_session in training_sessions
            if training_session.plan_id == active.id and training_session.ended_at is not None
        }
        # Week 1 is the seven-day interval beginning on start_date. Weekdays wrap within it.
        days = sorted(active.days, key=lambda day: (day.weekday - active.start_date.weekday()) % 7)
        for week in range(1, active.weeks + 1):
            for day in days:
                if (day.id, week) not in completed:
                    scheduled = active.start_date + timedelta(
                        days=(week - 1) * 7 + (day.weekday - active.start_date.weekday()) % 7
                    )
                    return NextTraining(
                        plan_id=active.id, day_id=day.id, week=week, scheduled_date=scheduled
                    )
        return None
