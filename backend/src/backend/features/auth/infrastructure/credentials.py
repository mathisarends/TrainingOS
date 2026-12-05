from uuid import UUID

from sqlalchemy.exc import IntegrityError
from sqlmodel import col, select
from sqlmodel.ext.asyncio.session import AsyncSession

from backend.features.auth.domain import CredentialRepository, PasswordCredential
from backend.features.users.domain import User
from backend.features.users.infrastructure.mapper import user_to_row

from .orm import PasswordCredentialRow


class SqlCredentialRepository(CredentialRepository):
    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def login_email(self, *, user_id: UUID) -> str | None:
        row = (
            await self._session.exec(
                select(PasswordCredentialRow).where(col(PasswordCredentialRow.user_id) == user_id)
            )
        ).one_or_none()
        return row.email if row else None

    async def find(self, *, email: str) -> PasswordCredential | None:
        # Authentication lookup precedes an owner identity; email is uniquely indexed.
        row = (
            await self._session.exec(
                select(PasswordCredentialRow).where(col(PasswordCredentialRow.email) == email)
            )
        ).one_or_none()
        return PasswordCredential(row.user_id, row.email, row.password_hash) if row else None

    async def register(self, *, credential: PasswordCredential) -> bool:
        try:
            async with self._session.begin_nested():
                self._session.add(user_to_row(User(id=credential.user_id)))
                await self._session.flush()
                self._session.add(
                    PasswordCredentialRow(
                        user_id=credential.user_id,
                        email=credential.email,
                        password_hash=credential.password_hash,
                    )
                )
                await self._session.flush()
            return True
        except IntegrityError:
            if await self.find(email=credential.email) is not None:
                return False
            raise
