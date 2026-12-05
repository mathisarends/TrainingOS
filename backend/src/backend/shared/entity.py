from datetime import UTC, datetime
from uuid import UUID


class Entity:
    def __init__(self, *, id: UUID, created_at: datetime | None = None) -> None:
        self._id = id
        self._created_at = created_at or datetime.now(UTC)

    @property
    def id(self) -> UUID:
        return self._id

    @property
    def created_at(self) -> datetime:
        return self._created_at


Aggregate = Entity
