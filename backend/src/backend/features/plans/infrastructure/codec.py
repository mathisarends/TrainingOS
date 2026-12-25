from datetime import date
from decimal import Decimal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, JsonValue

from backend.features.exercises.domain import CatalogKey, Category
from backend.features.plans.domain import (
    ExerciseTargets,
    Plan,
    PlannedExercise,
    PlanStatus,
    TrainingDay,
)


class _PlannedExercisePayload(BaseModel):
    model_config = ConfigDict(from_attributes=True, validate_by_name=True)

    id: UUID
    exercise_id: UUID
    exercise_name: str
    category: Category
    main: bool
    rest_seconds: int
    catalog_key: CatalogKey | None = Field(default=None, exclude_if=lambda key: key is None)
    manual_weeks: tuple[int, ...] = Field(default=(), exclude_if=lambda weeks: not weeks)
    weekly_targets: tuple[ExerciseTargets, ...] = Field(default=(), alias="prescriptions")

    def to_domain(self) -> PlannedExercise:
        return PlannedExercise(
            id=self.id,
            exercise_id=self.exercise_id,
            exercise_name=self.exercise_name,
            catalog_key=self.catalog_key,
            category=self.category,
            main=self.main,
            rest_seconds=self.rest_seconds,
            weekly_targets=self.weekly_targets,
            manual_weeks=self.manual_weeks,
        )


class _TrainingDayPayload(BaseModel):
    model_config = ConfigDict(from_attributes=True, validate_by_name=True)

    id: UUID
    name: str
    weekday: int
    exercises: tuple[_PlannedExercisePayload, ...] = Field(default=(), alias="slots")

    def to_domain(self) -> TrainingDay:
        return TrainingDay(
            id=self.id,
            name=self.name,
            weekday=self.weekday,
            exercises=tuple(exercise.to_domain() for exercise in self.exercises),
        )


class _PlanPayload(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    user_id: UUID
    title: str
    start_date: date
    weeks: int
    days: tuple[_TrainingDayPayload, ...]
    status: PlanStatus
    recommendations: bool
    progression_increment: Decimal | None = None
    deload: bool = False
    ended_on: date | None = None
    revision: int

    def to_domain(self) -> Plan:
        return Plan(
            id=self.id,
            user_id=self.user_id,
            title=self.title,
            start_date=self.start_date,
            weeks=self.weeks,
            days=tuple(day.to_domain() for day in self.days),
            status=self.status,
            recommendations=self.recommendations,
            progression_increment=self.progression_increment,
            deload=self.deload,
            ended_on=self.ended_on,
            revision=self.revision,
        )


def to_payload(plan: Plan) -> dict[str, JsonValue]:
    return _PlanPayload.model_validate(plan).model_dump(mode="json", by_alias=True)


def from_payload(data: dict[str, JsonValue]) -> Plan:
    payload: _PlanPayload = _PlanPayload.model_validate(data)
    return payload.to_domain()
