from decimal import Decimal
from uuid import UUID

from sqlalchemy import Column, Numeric
from sqlmodel import Field, SQLModel


class ExerciseRow(SQLModel, table=True):
    __tablename__ = "exercises"
    id: UUID = Field(primary_key=True)
    user_id: UUID = Field(foreign_key="users.id", ondelete="CASCADE", index=True)
    catalog_key: str | None = None
    name: str
    category: str
    main: bool
    archived: bool


class CategoryDefaultsRow(SQLModel, table=True):
    __tablename__ = "exercise_category_defaults"
    user_id: UUID = Field(foreign_key="users.id", ondelete="CASCADE", primary_key=True)
    category: str = Field(primary_key=True)
    rest_seconds: int
    sets: int
    reps: int
    target_rpe: Decimal = Field(sa_column=Column(Numeric(3, 1), nullable=False))
