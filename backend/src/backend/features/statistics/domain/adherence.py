from collections.abc import Iterator
from dataclasses import dataclass
from datetime import date, timedelta
from decimal import Decimal
from enum import StrEnum
from uuid import UUID
from zoneinfo import ZoneInfo

from backend.features.plans.domain import Plan, PlanStatus, ScheduledDay
from backend.features.training_sessions.domain import TrainingSession


class Attendance(StrEnum):
    COMPLETED = "completed"
    MISSED = "missed"
    PENDING = "pending"


@dataclass(frozen=True, slots=True)
class AttendanceDay:
    plan_id: UUID
    week: int
    day_id: UUID
    scheduled_date: date
    status: Attendance
    training_session_id: UUID | None


@dataclass(frozen=True, slots=True)
class Adherence:
    days: tuple[AttendanceDay, ...]
    completed_sessions: int
    missed_sessions: int
    session_completion_percent: Decimal | None
    planned_sets: int
    completed_planned_sets: int
    set_completion_percent: Decimal | None
    average_rpe_delta: Decimal | None
    average_duration_seconds: Decimal | None
    consecutive_weeks: int


def adherence(
    *,
    plans: list[Plan],
    history: list[TrainingSession],
    finished_ids: set[UUID],
    selected: list[TrainingSession],
    start: date,
    through: date,
    zone: ZoneInfo,
) -> Adherence:
    recorded = {(s.plan_id, s.day_id, s.week): s for s in history}
    days = []
    planned_sets = completed_sets = 0
    for plan in plans:
        for scheduled in plan.schedule():
            if not start <= scheduled.date <= through:
                continue
            session = recorded.get((plan.id, scheduled.day.id, scheduled.week))
            if session is None and not _expects_training(plan, scheduled.date):
                continue
            status = _status(
                session, finished_ids=finished_ids, has_passed=scheduled.date < through
            )
            days.append(
                AttendanceDay(
                    plan_id=plan.id,
                    week=scheduled.week,
                    day_id=scheduled.day.id,
                    scheduled_date=scheduled.date,
                    status=status,
                    training_session_id=session.id if session else None,
                )
            )
            if status == Attendance.PENDING:
                continue
            if session is None:
                planned_sets += _planned_sets(scheduled)
            else:
                planned_sets += _captured_sets(session)
                completed_sets += _completed_sets(session)
    known_plans = {plan.id for plan in plans}
    sessions_of_deleted_plans = [s for s in selected if s.plan_id not in known_plans]
    for session in sessions_of_deleted_plans:
        days.append(
            AttendanceDay(
                plan_id=session.plan_id,
                week=session.week,
                day_id=session.day_id,
                scheduled_date=session.started_at.astimezone(zone).date(),
                status=Attendance.COMPLETED,
                training_session_id=session.id,
            )
        )
        planned_sets += _captured_sets(session)
        completed_sets += _completed_sets(session)
    durations = [s.duration_seconds for s in selected if s.duration_seconds is not None]
    deltas = list(_rpe_deltas(selected))
    days.sort(key=lambda item: (item.scheduled_date, item.plan_id, item.day_id))
    completed = sum(day.status == Attendance.COMPLETED for day in days)
    missed = sum(day.status == Attendance.MISSED for day in days)
    return Adherence(
        days=tuple(days),
        completed_sessions=completed,
        missed_sessions=missed,
        session_completion_percent=_percent(completed, completed + missed),
        planned_sets=planned_sets,
        completed_planned_sets=completed_sets,
        set_completion_percent=_percent(completed_sets, planned_sets),
        average_rpe_delta=sum(deltas, Decimal(0)) / len(deltas) if deltas else None,
        average_duration_seconds=Decimal(sum(durations)) / len(durations) if durations else None,
        consecutive_weeks=_streak(days, start, through),
    )


def _expects_training(plan: Plan, on: date) -> bool:
    if plan.ended_on is not None:
        return on <= plan.ended_on
    return plan.status in (PlanStatus.ACTIVE, PlanStatus.ENDED)


def _status(
    session: TrainingSession | None, *, finished_ids: set[UUID], has_passed: bool
) -> Attendance:
    if session is None:
        return Attendance.MISSED if has_passed else Attendance.PENDING
    return Attendance.COMPLETED if session.id in finished_ids else Attendance.PENDING


def _planned_sets(scheduled: ScheduledDay) -> int:
    return sum(
        exercise.targets_for_week(scheduled.week).sets for exercise in scheduled.day.exercises
    )


def _captured_sets(session: TrainingSession) -> int:
    return sum(slot.prescription.sets for slot in session.slots)


def _completed_sets(session: TrainingSession) -> int:
    return sum(min(len(slot.sets), slot.prescription.sets) for slot in session.slots)


def _rpe_deltas(sessions: list[TrainingSession]) -> Iterator[Decimal]:
    for session in sessions:
        for slot in session.slots:
            for work_set in slot.sets:
                yield work_set.rpe - slot.prescription.target_rpe


def _percent(value: int, total: int) -> Decimal | None:
    return Decimal(value * 100) / total if total else None


def _streak(days: list[AttendanceDay], start: date, through: date) -> int:
    by_week: dict[date, list[Attendance]] = {}
    for item in days:
        monday = item.scheduled_date - timedelta(days=item.scheduled_date.weekday())
        by_week.setdefault(monday, []).append(item.status)
    streak = 0
    for offset in range(0, (through - start).days + 1, 7):
        monday = start + timedelta(days=offset)
        states = by_week.get(monday, [])
        if (through - monday).days < 6:
            if Attendance.MISSED in states:
                streak = 0
            break
        streak = streak + 1 if states and all(s == Attendance.COMPLETED for s in states) else 0
    return streak
