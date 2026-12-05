from dataclasses import dataclass
from datetime import date
from decimal import Decimal
from uuid import UUID, uuid4

from backend.features.exercises.domain import ExerciseRepository, resolve_defaults
from backend.features.plans.domain import (
    ExerciseTargets,
    Plan,
    PlannedExercise,
    PlanRepository,
    PlanStatus,
    TrainingDay,
)
from backend.shared import Conflict, NotFound

from .duplication import duplicate_plan


@dataclass(frozen=True)
class DayDefinition:
    name: str
    weekday: int


@dataclass(frozen=True)
class ProgressionPreview:
    base_revision: int
    plan: Plan


class PlanService:
    def __init__(
        self,
        plan_repository: PlanRepository,
        exercise_repository: ExerciseRepository,
    ) -> None:
        self._plans: PlanRepository = plan_repository
        self._exercises: ExerciseRepository = exercise_repository

    async def list(self, *, user_id: UUID) -> list[Plan]:
        return await self._plans.list(user_id=user_id)

    async def get(self, *, user_id: UUID, plan_id: UUID) -> Plan:
        plan = await self._plans.get(user_id=user_id, plan_id=plan_id)
        if plan is None:
            raise NotFound
        return plan

    async def create(
        self,
        *,
        user_id: UUID,
        title: str,
        start_date: date,
        weeks: int,
        days: tuple[DayDefinition, ...],
    ) -> Plan:
        training_days = tuple(
            TrainingDay(id=uuid4(), name=day.name, weekday=day.weekday) for day in days
        )
        plan = Plan(
            id=uuid4(),
            user_id=user_id,
            title=title,
            start_date=start_date,
            weeks=weeks,
            days=training_days,
        )
        await self._plans.save(plan=plan)
        return plan

    async def configure(
        self,
        *,
        user_id: UUID,
        plan_id: UUID,
        title: str,
        start_date: date,
        recommendations: bool,
    ) -> Plan:
        plan = await self.get(user_id=user_id, plan_id=plan_id)
        plan.configure(title=title, start_date=start_date, recommendations=recommendations)
        await self._plans.save(plan=plan)
        return plan

    async def set_status(self, *, user_id: UUID, plan_id: UUID, status: PlanStatus) -> Plan:
        plan = await self.get(user_id=user_id, plan_id=plan_id)
        if status == PlanStatus.ACTIVE:
            for current in await self._plans.list(user_id=user_id):
                if current.status == PlanStatus.ACTIVE and current.id != plan.id:
                    current.set_status(PlanStatus.ENDED)
                    await self._plans.save(plan=current)
        plan.set_status(status)
        await self._plans.save(plan=plan)
        return plan

    async def add_exercise(
        self,
        *,
        user_id: UUID,
        plan_id: UUID,
        day_id: UUID,
        exercise_id: UUID,
        rest_seconds: int | None,
    ) -> Plan:
        plan = await self.get(user_id=user_id, plan_id=plan_id)
        plan.day(day_id)
        exercise = await self._exercises.get(user_id=user_id, exercise_id=exercise_id)
        if exercise is None:
            raise NotFound
        if exercise.archived:
            raise Conflict("Archived exercises cannot be added to plans")
        defaults = next(
            item
            for item in resolve_defaults(await self._exercises.list_defaults(user_id=user_id))
            if item.category == exercise.category
        )
        planned = PlannedExercise(
            id=uuid4(),
            exercise_id=exercise.id,
            exercise_name=exercise.name,
            category=exercise.category,
            main=exercise.main,
            rest_seconds=defaults.rest_seconds if rest_seconds is None else rest_seconds,
            weekly_targets=tuple(
                ExerciseTargets(
                    week=week,
                    sets=defaults.sets,
                    reps=defaults.reps,
                    target_rpe=defaults.target_rpe,
                )
                for week in range(1, plan.weeks + 1)
            ),
        )
        plan.add_exercise(day_id=day_id, exercise=planned)
        await self._plans.save(plan=plan)
        return plan

    async def reorder_exercises(
        self, *, user_id: UUID, plan_id: UUID, day_id: UUID, exercise_ids: tuple[UUID, ...]
    ) -> Plan:
        plan = await self.get(user_id=user_id, plan_id=plan_id)
        plan.reorder_exercises(day_id=day_id, exercise_ids=exercise_ids)
        await self._plans.save(plan=plan)
        return plan

    async def edit_day(
        self, *, user_id: UUID, plan_id: UUID, day_id: UUID, definition: DayDefinition
    ) -> Plan:
        plan = await self.get(user_id=user_id, plan_id=plan_id)
        plan.edit_day(day_id=day_id, name=definition.name, weekday=definition.weekday)
        await self._plans.save(plan=plan)
        return plan

    async def edit_exercise(
        self,
        *,
        user_id: UUID,
        plan_id: UUID,
        day_id: UUID,
        planned_exercise_id: UUID,
        rest_seconds: int | None,
    ) -> Plan:
        plan = await self.get(user_id=user_id, plan_id=plan_id)
        plan.edit_exercise(
            day_id=day_id, planned_exercise_id=planned_exercise_id, rest_seconds=rest_seconds
        )
        await self._plans.save(plan=plan)
        return plan

    async def set_targets(
        self, *, user_id: UUID, plan_id: UUID, planned_exercise_id: UUID, targets: ExerciseTargets
    ) -> Plan:
        plan = await self.get(user_id=user_id, plan_id=plan_id)
        plan.set_targets(planned_exercise_id=planned_exercise_id, targets=targets)
        await self._plans.save(plan=plan)
        return plan

    async def copy_week(self, *, user_id: UUID, plan_id: UUID, week: int) -> Plan:
        plan = await self.get(user_id=user_id, plan_id=plan_id)
        plan.copy_week(week)
        await self._plans.save(plan=plan)
        return plan

    async def preview_progression(
        self, *, user_id: UUID, plan_id: UUID, increment: Decimal, deload: bool
    ) -> ProgressionPreview:
        plan = await self.get(user_id=user_id, plan_id=plan_id)
        return ProgressionPreview(
            base_revision=plan.revision,
            plan=plan.with_progression(increment=increment, deload=deload),
        )

    async def apply_progression(
        self,
        *,
        user_id: UUID,
        plan_id: UUID,
        increment: Decimal,
        deload: bool,
        expected_revision: int,
    ) -> Plan:
        plan = await self.get(user_id=user_id, plan_id=plan_id)
        if expected_revision != plan.revision:
            raise Conflict("Plan changed; request a new progression preview")
        updated = plan.with_progression(increment=increment, deload=deload)
        await self._plans.save(plan=updated)
        return updated

    async def duplicate(
        self, *, user_id: UUID, plan_id: UUID, title: str, start_date: date
    ) -> Plan:
        original = await self.get(user_id=user_id, plan_id=plan_id)
        plan = duplicate_plan(original, user_id=user_id, title=title, start_date=start_date)
        await self._plans.save(plan=plan)
        return plan

    async def remove(self, *, user_id: UUID, plan_id: UUID) -> None:
        await self.get(user_id=user_id, plan_id=plan_id)
        await self._plans.delete(user_id=user_id, plan_id=plan_id)
