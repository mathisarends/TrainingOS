from abc import ABC, abstractmethod
from dataclasses import dataclass
from datetime import datetime
from uuid import UUID

from .models import TrainingSession


@dataclass(frozen=True, slots=True)
class SessionReference:
    id: UUID
    day_id: UUID
    week: int
    duration_seconds: int | None


class TrainingSessionRepository(ABC):
    @abstractmethod
    async def for_plan(self, *, user_id: UUID, plan_id: UUID) -> list[SessionReference]: ...

    @abstractmethod
    async def page(
        self,
        *,
        user_id: UUID,
        offset: int,
        limit: int,
        started_from: datetime | None,
        started_before: datetime | None,
    ) -> list[TrainingSession]: ...

    @abstractmethod
    async def list(self, *, user_id: UUID) -> list[TrainingSession]: ...

    @abstractmethod
    async def get(self, *, user_id: UUID, training_session_id: UUID) -> TrainingSession | None: ...

    @abstractmethod
    async def save(self, *, training_session: TrainingSession) -> None: ...
