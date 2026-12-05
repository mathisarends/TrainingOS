from abc import ABC, abstractmethod
from dataclasses import dataclass
from uuid import UUID

from .models import TrainingSession


@dataclass(frozen=True)
class SessionReference:
    id: UUID
    day_id: UUID
    week: int
    completed: bool


class TrainingSessionRepository(ABC):
    @abstractmethod
    async def for_plan(self, *, user_id: UUID, plan_id: UUID) -> list[SessionReference]: ...

    @abstractmethod
    async def list(self, *, user_id: UUID) -> list[TrainingSession]: ...

    @abstractmethod
    async def get(self, *, user_id: UUID, training_session_id: UUID) -> TrainingSession | None: ...

    @abstractmethod
    async def save(self, *, training_session: TrainingSession) -> None: ...
