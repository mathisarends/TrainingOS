from uuid import UUID

from sqlalchemy import JSON, Column
from sqlmodel import Field, SQLModel


class UserRow(SQLModel, table=True):
    __tablename__ = "users"
    id: UUID = Field(primary_key=True)
    preferences: dict[str, str | None] = Field(sa_column=Column(JSON, nullable=False))
