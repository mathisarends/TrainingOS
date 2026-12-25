from dataclasses import dataclass
from datetime import date, datetime
from decimal import Decimal
from uuid import UUID
from zoneinfo import ZoneInfo

from backend.features.exercises.domain import CatalogKey
from backend.features.training_sessions.domain import TrainingSession, e1rm
from backend.features.users.domain import Preferences


@dataclass(frozen=True, slots=True)
class PersonalRecord:
    exercise_id: UUID
    exercise_name: str
    catalog_key: CatalogKey | None
    training_session_id: UUID
    set_id: UUID
    performed_at: datetime
    weight_kg: Decimal
    reps: int
    rpe: Decimal
    e1rm_kg: Decimal
    gain_kg: Decimal | None


@dataclass(frozen=True, slots=True)
class RecordHistory:
    baseline: tuple[PersonalRecord, ...]
    records: tuple[PersonalRecord, ...]


def personal_records(
    *,
    sessions: list[TrainingSession],
    main_ids: set[UUID],
    preferences: Preferences,
    start: date,
    zone: ZoneInfo,
) -> RecordHistory:
    best: dict[UUID, PersonalRecord] = {}
    baseline: dict[UUID, PersonalRecord] = {}
    records: list[PersonalRecord] = []
    for session in sorted(sessions, key=lambda item: (item.started_at, item.id)):
        winners: dict[UUID, PersonalRecord] = {}
        for slot in session.slots:
            if slot.exercise_id not in main_ids:
                continue
            previous = best.get(slot.exercise_id)
            for work_set in slot.sets:
                estimate = e1rm(
                    weight_kg=work_set.weight_kg,
                    reps=work_set.reps,
                    rpe=work_set.rpe,
                    preferences=preferences,
                )
                current = winners.get(slot.exercise_id, previous)
                if estimate <= (current.e1rm_kg if current else 0):
                    continue
                winners[slot.exercise_id] = PersonalRecord(
                    slot.exercise_id,
                    slot.exercise_name,
                    slot.catalog_key,
                    session.id,
                    work_set.id,
                    session.started_at,
                    work_set.weight_kg,
                    work_set.reps,
                    work_set.rpe,
                    estimate,
                    estimate - previous.e1rm_kg if previous else None,
                )
        best.update(winners)
        if session.started_at.astimezone(zone).date() < start:
            baseline.update(winners)
        else:
            records.extend(winners.values())
    return RecordHistory(baseline=tuple(baseline.values()), records=tuple(records))
