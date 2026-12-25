from uuid import UUID

from pydantic import JsonValue
from sqlalchemy import JSON, Column, Index, String, text
from sqlmodel import Field, SQLModel


class PlanRow(SQLModel, table=True):
    __tablename__ = "plans"
    __table_args__ = (
        Index(
            "uq_active_plan",
            "user_id",
            unique=True,
            postgresql_where=text("status = 'active'"),
            sqlite_where=text("status = 'active'"),
        ),
    )
    id: UUID = Field(primary_key=True)
    user_id: UUID = Field(foreign_key="users.id", ondelete="CASCADE", index=True)
    status: str = Field(sa_column=Column(String(16), nullable=False))
    payload: dict[str, JsonValue] = Field(sa_column=Column(JSON, nullable=False))


class TemplateRow(SQLModel, table=True):
    __tablename__ = "plan_templates"
    token_hash: str = Field(primary_key=True)
    user_id: UUID = Field(foreign_key="users.id", ondelete="CASCADE", index=True)
    payload: dict[str, JsonValue] = Field(sa_column=Column(JSON, nullable=False))
