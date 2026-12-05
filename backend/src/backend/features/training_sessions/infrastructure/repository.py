from datetime import UTC, datetime
from typing import cast
from uuid import UUID

from pydantic import TypeAdapter
from sqlmodel import col, select
from sqlmodel.ext.asyncio.session import AsyncSession
from sqlmodel.sql.expression import Select

from backend.features.training_sessions.domain import (
    SessionReference,
    TrainingSession,
    TrainingSessionRepository,
    TrainingSessionSlot,
)

from .orm import TrainingSessionRow

slots_adapter = TypeAdapter(tuple[TrainingSessionSlot, ...])


def to_domain(row: TrainingSessionRow) -> TrainingSession:
    data = row.payload
    return TrainingSession(
        id=row.id,
        user_id=row.user_id,
        plan_id=row.plan_id,
        day_id=row.day_id,
        week=row.week,
        plan_title=str(data["plan_title"]),
        day_name=str(data["day_name"]),
        slots=slots_adapter.validate_python(data["slots"]),
        started_at=datetime.fromisoformat(str(data["started_at"])),
        ended_at=datetime.fromisoformat(str(data["ended_at"])) if data["ended_at"] else None,
        rest_ends_at=datetime.fromisoformat(str(data["rest_ends_at"]))
        if data["rest_ends_at"]
        else None,
    )


class SqlTrainingSessionRepository(TrainingSessionRepository):
    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def for_plan(self, *, user_id: UUID, plan_id: UUID) -> list[SessionReference]:
        references: Select[UUID, UUID, int, datetime, datetime | None] = Select(
            col(TrainingSessionRow.id),
            col(TrainingSessionRow.day_id),
            col(TrainingSessionRow.week),
            col(TrainingSessionRow.started_at),
            col(TrainingSessionRow.ended_at),
        )
        rows = await self._session.exec(
            references.where(
                col(TrainingSessionRow.user_id) == user_id,
                col(TrainingSessionRow.plan_id) == plan_id,
            )
        )
        return [
            SessionReference(
                id=id,
                day_id=day_id,
                week=week,
                duration_seconds=int((end - start).total_seconds()) if end else None,
            )
            for id, day_id, week, start, end in rows
        ]

    async def page(
        self,
        *,
        user_id: UUID,
        offset: int,
        limit: int,
        started_from: datetime | None,
        started_before: datetime | None,
    ) -> list[TrainingSession]:
        query = select(TrainingSessionRow).where(col(TrainingSessionRow.user_id) == user_id)
        started_at = col(TrainingSessionRow.started_at)
        if started_from is not None:
            query = query.where(started_at >= started_from.astimezone(UTC))
        if started_before is not None:
            query = query.where(started_at < started_before.astimezone(UTC))
        rows = await self._session.exec(
            query.order_by(started_at.desc(), col(TrainingSessionRow.id).desc())
            .offset(offset)
            .limit(limit)
        )
        return [to_domain(row) for row in rows]

    async def list(self, *, user_id: UUID) -> list[TrainingSession]:
        rows = await self._session.exec(
            select(TrainingSessionRow)
            .where(col(TrainingSessionRow.user_id) == user_id)
            .order_by(col(TrainingSessionRow.started_at), col(TrainingSessionRow.id))
        )
        return [to_domain(row) for row in rows]

    async def get(self, *, user_id: UUID, training_session_id: UUID) -> TrainingSession | None:
        row = (
            await self._session.exec(
                select(TrainingSessionRow).where(
                    col(TrainingSessionRow.user_id) == user_id,
                    col(TrainingSessionRow.id) == training_session_id,
                )
            )
        ).one_or_none()
        return to_domain(row) if row else None

    async def save(self, *, training_session: TrainingSession) -> None:
        payload = {
            "plan_title": training_session.plan_title,
            "day_name": training_session.day_name,
            "started_at": training_session.started_at.isoformat(),
            "ended_at": training_session.ended_at.isoformat()
            if training_session.ended_at
            else None,
            "rest_ends_at": training_session.rest_ends_at.isoformat()
            if training_session.rest_ends_at
            else None,
            "slots": slots_adapter.dump_python(training_session.slots, mode="json"),
        }
        row = TrainingSessionRow(
            id=training_session.id,
            user_id=training_session.user_id,
            plan_id=training_session.plan_id,
            day_id=training_session.day_id,
            week=training_session.week,
            started_at=training_session.started_at.astimezone(UTC),
            ended_at=training_session.ended_at.astimezone(UTC)
            if training_session.ended_at
            else None,
            payload=cast(dict[str, object], payload),
        )
        await self._session.merge(row)
        await self._session.flush()
