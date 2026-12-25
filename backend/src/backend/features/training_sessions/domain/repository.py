from abc import ABC, abstractmethod
from dataclasses import dataclass
from datetime import datetime
from uuid import UUID

from backend.shared import InvalidInput

from .models import TrainingSession


@dataclass(frozen=True, slots=True)
class SessionReference:
    id: UUID
    day_id: UUID
    week: int
    duration_seconds: int | None


@dataclass(frozen=True, slots=True)
class SessionWindow:
    offset: int
    limit: int
    started_from: datetime | None = None
    started_before: datetime | None = None

    def __post_init__(self) -> None:
        self._validate_order()

    def _validate_order(self) -> None:
        if self.started_from is None or self.started_before is None:
            return
        if self.started_from >= self.started_before:
            raise InvalidInput("Start of history window must precede its end")


class TrainingSessionRepository(ABC):
    @abstractmethod
    async def for_plan(self, *, user_id: UUID, plan_id: UUID) -> list[SessionReference]: ...

    @abstractmethod
    async def page(self, *, user_id: UUID, window: SessionWindow) -> list[TrainingSession]: ...

    @abstractmethod
    async def list(self, *, user_id: UUID) -> list[TrainingSession]: ...

    @abstractmethod
    async def get(self, *, user_id: UUID, training_session_id: UUID) -> TrainingSession | None: ...

    @abstractmethod
    async def save(self, *, training_session: TrainingSession) -> None: ...
