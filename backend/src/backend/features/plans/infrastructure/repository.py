from uuid import UUID

from sqlalchemy import delete
from sqlmodel import col, select
from sqlmodel.ext.asyncio.session import AsyncSession

from backend.features.plans.domain import Plan, PlanRepository
from backend.platform.database.orm import PlanRow, TemplateRow

from .codec import from_payload, to_payload


class SqlPlanRepository(PlanRepository):
    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def templates(self, *, user_id: UUID) -> list[Plan]:
        rows = await self._session.exec(
            select(TemplateRow).where(col(TemplateRow.user_id) == user_id)
        )
        return [from_payload(row.payload) for row in rows]

    async def list(self, *, user_id: UUID) -> list[Plan]:
        rows = await self._session.exec(
            select(PlanRow).where(col(PlanRow.user_id) == user_id).order_by(col(PlanRow.id))
        )
        return [from_payload(row.payload) for row in rows]

    async def get(self, *, user_id: UUID, plan_id: UUID) -> Plan | None:
        row = await self._owned_row(user_id=user_id, plan_id=plan_id)
        return from_payload(row.payload) if row else None

    async def save(self, *, plan: Plan) -> None:
        row = await self._owned_row(user_id=plan.user_id, plan_id=plan.id)
        payload = to_payload(plan)
        if row is None:
            self._session.add(
                PlanRow(id=plan.id, user_id=plan.user_id, status=plan.status, payload=payload)
            )
        else:
            row.status = plan.status
            row.payload = payload
        await self._session.flush()

    async def delete(self, *, user_id: UUID, plan_id: UUID) -> None:
        await self._session.exec(
            delete(PlanRow).where(col(PlanRow.user_id) == user_id, col(PlanRow.id) == plan_id)
        )

    async def share(self, *, user_id: UUID, token_hash: str, plan: Plan) -> None:
        self._session.add(
            TemplateRow(token_hash=token_hash, user_id=user_id, payload=to_payload(plan))
        )
        await self._session.flush()

    async def template(self, *, token_hash: str) -> Plan | None:
        row = await self._session.get(TemplateRow, token_hash)
        return from_payload(row.payload) if row else None

    async def revoke(self, *, user_id: UUID, token_hash: str) -> None:
        await self._session.exec(
            delete(TemplateRow).where(
                col(TemplateRow.user_id) == user_id, col(TemplateRow.token_hash) == token_hash
            )
        )

    async def _owned_row(self, *, user_id: UUID, plan_id: UUID) -> PlanRow | None:
        rows = await self._session.exec(
            select(PlanRow).where(col(PlanRow.user_id) == user_id, col(PlanRow.id) == plan_id)
        )
        return rows.one_or_none()
