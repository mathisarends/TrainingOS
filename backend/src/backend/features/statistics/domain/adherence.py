from dataclasses import dataclass
from datetime import date, timedelta
from decimal import Decimal
from enum import StrEnum
from uuid import UUID
from zoneinfo import ZoneInfo

from backend.features.plans.domain import Plan, PlanStatus, TrainingDay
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
        for week, day, scheduled in plan.schedule():
            if not start <= scheduled <= through:
                continue
            session = recorded.get((plan.id, day.id, week))
            if session is None and (
                (plan.status not in (PlanStatus.ACTIVE, PlanStatus.ENDED) and plan.ended_on is None)
                or (plan.ended_on and scheduled > plan.ended_on)
            ):
                continue
            if session is not None and session.id in finished_ids:
                status = Attendance.COMPLETED
            elif scheduled < through and session is None:
                status = Attendance.MISSED
            else:
                status = Attendance.PENDING
            days.append(
                AttendanceDay(
                    plan.id, week, day.id, scheduled, status, session.id if session else None
                )
            )
            if status == Attendance.PENDING:
                continue
            if session is None:
                planned_sets += _planned_sets(day, week)
            else:
                planned_sets += sum(slot.prescription.sets for slot in session.slots)
                completed_sets += sum(
                    min(len(slot.sets), slot.prescription.sets) for slot in session.slots
                )
    # Deleted plans have no calendar. Their completed sessions retain the captured targets.
    known_plans = {plan.id for plan in plans}
    for session in selected:
        if session.plan_id in known_plans:
            continue
        days.append(
            AttendanceDay(
                session.plan_id,
                session.week,
                session.day_id,
                session.started_at.astimezone(zone).date(),
                Attendance.COMPLETED,
                session.id,
            )
        )
        planned_sets += sum(slot.prescription.sets for slot in session.slots)
        completed_sets += sum(min(len(slot.sets), slot.prescription.sets) for slot in session.slots)
    durations = [s.duration_seconds for s in selected if s.duration_seconds is not None]
    deltas = [
        work_set.rpe - slot.prescription.target_rpe
        for s in selected
        for slot in s.slots
        for work_set in slot.sets
    ]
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


def _planned_sets(day: TrainingDay, week: int) -> int:
    return sum(slot.targets_for_week(week).sets for slot in day.exercises)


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
