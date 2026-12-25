from dataclasses import dataclass
from datetime import date, datetime, timedelta
from uuid import UUID
from zoneinfo import ZoneInfo

from backend.features.exercises.domain import ExerciseRepository
from backend.features.plans.domain import PlanRepository
from backend.features.statistics.domain import (
    Adherence,
    PersonalRecord,
    WeeklyVolume,
    adherence,
    personal_records,
    weekly_volume,
)
from backend.features.training_sessions.domain import TrainingSessionRepository
from backend.features.users.domain import Preferences
from backend.shared import InvalidInput


@dataclass(frozen=True, slots=True)
class TrainingStatistics:
    start_date: date
    through: date
    weekly_volume: tuple[WeeklyVolume, ...]
    adherence: Adherence
    baseline_records: tuple[PersonalRecord, ...]
    records: tuple[PersonalRecord, ...]


class StatisticsQuery:
    def __init__(
        self,
        plan_repository: PlanRepository,
        training_session_repository: TrainingSessionRepository,
        exercise_repository: ExerciseRepository,
    ) -> None:
        self._plans = plan_repository
        self._sessions = training_session_repository
        self._exercises = exercise_repository

    async def __call__(
        self, *, user_id: UUID, preferences: Preferences, weeks: int, through: date | None
    ) -> TrainingStatistics:
        zone = ZoneInfo(preferences.timezone)
        today = datetime.now(zone).date()
        end = through or today
        offset = end.weekday() + (weeks - 1) * 7
        if end > today or end.toordinal() <= offset + 7:
            raise InvalidInput("Statistics end date is outside the supported reporting period")
        start = end - timedelta(days=offset)
        plans = await self._plans.list(user_id=user_id)
        sessions = await self._sessions.list(user_id=user_id)
        history = [s for s in sessions if s.started_at.astimezone(zone).date() <= end]
        finished = [s for s in history if s.ended_at and s.ended_at.astimezone(zone).date() <= end]
        main_ids = {item.id for item in await self._exercises.list(user_id=user_id) if item.main}
        record_history = personal_records(
            sessions=finished, main_ids=main_ids, preferences=preferences, start=start, zone=zone
        )
        selected = [s for s in finished if s.started_at.astimezone(zone).date() >= start]
        finished_ids = {s.id for s in finished}
        attendance = adherence(
            plans=plans,
            history=history,
            finished_ids=finished_ids,
            selected=selected,
            start=start,
            through=end,
            zone=zone,
        )
        return TrainingStatistics(
            start_date=start,
            through=end,
            weekly_volume=weekly_volume(finished, start=start, through=end, zone=zone),
            adherence=attendance,
            baseline_records=record_history.baseline,
            records=record_history.records,
        )
