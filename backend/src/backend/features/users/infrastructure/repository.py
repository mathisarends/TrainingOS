from uuid import UUID

from sqlalchemy import delete
from sqlmodel import col, select
from sqlmodel.ext.asyncio.session import AsyncSession

from backend.features.users.domain import User, UserRepository

from .mapper import user_from_row, user_to_row
from .orm import UserRow


class SqlUserRepository(UserRepository):
    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def get(self, *, user_id: UUID, lock: bool = False) -> User | None:
        query = select(UserRow).where(col(UserRow.id) == user_id)
        if lock:
            query = query.with_for_update().execution_options(populate_existing=True)
        row = (await self._session.exec(query)).one_or_none()
        return user_from_row(row) if row else None

    async def save(self, *, user: User) -> None:
        row = user_to_row(user)
        await self._session.merge(row)
        await self._session.flush()

    async def delete(self, *, user_id: UUID) -> None:
        await self._session.exec(delete(UserRow).where(col(UserRow.id) == user_id))
