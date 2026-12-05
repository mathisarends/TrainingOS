from datetime import date
from decimal import Decimal
from typing import cast
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, TypeAdapter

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


_days_adapter = TypeAdapter(tuple[_TrainingDayPayload, ...])


def to_payload(plan: Plan) -> dict[str, object]:
    days = _days_adapter.validate_python(plan.days)
    return {
        "id": str(plan.id),
        "user_id": str(plan.user_id),
        "title": plan.title,
        "start_date": plan.start_date.isoformat(),
        "weeks": plan.weeks,
        "days": _days_adapter.dump_python(days, mode="json", by_alias=True),
        "status": plan.status.value,
        "recommendations": plan.recommendations,
        "progression_increment": str(plan.progression_increment)
        if plan.progression_increment is not None
        else None,
        "deload": plan.deload,
        "ended_on": plan.ended_on.isoformat() if plan.ended_on else None,
        "revision": plan.revision,
    }


def from_payload(data: dict[str, object]) -> Plan:
    days: tuple[_TrainingDayPayload, ...] = _days_adapter.validate_python(data["days"])
    return Plan(
        id=UUID(str(data["id"])),
        user_id=UUID(str(data["user_id"])),
        title=str(data["title"]),
        start_date=date.fromisoformat(str(data["start_date"])),
        weeks=cast(int, data["weeks"]),
        days=tuple(day.to_domain() for day in days),
        status=PlanStatus(str(data["status"])),
        recommendations=cast(bool, data["recommendations"]),
        progression_increment=Decimal(str(data["progression_increment"]))
        if data.get("progression_increment") is not None
        else None,
        deload=bool(data.get("deload", False)),
        ended_on=date.fromisoformat(str(data["ended_on"])) if data.get("ended_on") else None,
        revision=cast(int, data["revision"]),
    )
