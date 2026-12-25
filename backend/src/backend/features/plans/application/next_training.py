from dataclasses import dataclass
from datetime import date
from uuid import UUID

from backend.features.plans.domain import Plan, PlanRepository, PlanStatus
from backend.features.training_sessions.domain import TrainingSessionRepository


@dataclass(frozen=True, slots=True)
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

    async def __call__(self, *, user_id: UUID) -> NextTraining | None:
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
        active: Plan | None = next(
            (plan for plan in plans if plan.status == PlanStatus.ACTIVE), None
        )
        if active is None:
            return None
        completed = {
            (training_session.day_id, training_session.week)
            for training_session in training_sessions
            if training_session.plan_id == active.id and training_session.ended_at is not None
        }
        for scheduled in active.schedule():
            if (scheduled.day.id, scheduled.week) not in completed:
                return NextTraining(
                    plan_id=active.id,
                    day_id=scheduled.day.id,
                    week=scheduled.week,
                    scheduled_date=scheduled.date,
                )
        return None
