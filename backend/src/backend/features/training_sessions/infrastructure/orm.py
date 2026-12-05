from datetime import datetime
from uuid import UUID

from sqlalchemy import JSON, Column, DateTime, Index, UniqueConstraint, text
from sqlmodel import Field, SQLModel


class TrainingSessionRow(SQLModel, table=True):
    __tablename__ = "training_sessions"
    __table_args__ = (
        Index("ix_training_session_history", "user_id", "started_at", "id"),
        UniqueConstraint("user_id", "plan_id", "day_id", "week"),
        Index(
            "uq_running_training_session",
            "user_id",
            unique=True,
            postgresql_where=text("ended_at IS NULL"),
            sqlite_where=text("ended_at IS NULL"),
        ),
    )
    id: UUID = Field(primary_key=True)
    user_id: UUID = Field(foreign_key="users.id", ondelete="CASCADE", index=True)
    # Historical references deliberately survive plan/slot deletion.
    plan_id: UUID = Field(index=True)
    day_id: UUID
    week: int
    started_at: datetime = Field(sa_column=Column(DateTime(timezone=True), nullable=False))
    ended_at: datetime | None = Field(default=None, sa_column=Column(DateTime(timezone=True)))
    payload: dict[str, object] = Field(sa_column=Column(JSON, nullable=False))
