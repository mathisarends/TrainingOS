from collections.abc import Sequence
from dataclasses import replace
from uuid import UUID

from backend.features.exercises.domain import (
    Category,
    CategoryDefaults,
    Exercise,
    ExerciseRepository,
    resolve_defaults,
)
from backend.features.plans.domain import PlanRepository
from backend.features.training_sessions.domain import TrainingSessionRepository
from backend.shared import Conflict, NotFound


class ExerciseService:
    def __init__(
        self,
        exercise_repository: ExerciseRepository,
        training_session_repository: TrainingSessionRepository,
        plan_repository: PlanRepository,
    ) -> None:
        self._exercises: ExerciseRepository = exercise_repository
        self._training_sessions: TrainingSessionRepository = training_session_repository
        self._plans: PlanRepository = plan_repository

    async def list(self, *, user_id: UUID) -> list[Exercise]:
        return await self._exercises.list(user_id=user_id)

    async def defaults(self, *, user_id: UUID) -> Sequence[CategoryDefaults]:
        return resolve_defaults(await self._exercises.list_defaults(user_id=user_id))

    async def configure_defaults(
        self, *, user_id: UUID, defaults: CategoryDefaults
    ) -> CategoryDefaults:
        await self._exercises.save_defaults(user_id=user_id, defaults=defaults)
        return defaults

    async def create(self, *, user_id: UUID, name: str, category: Category, main: bool) -> Exercise:
        exercise = Exercise(user_id=user_id, name=name, category=category, main=main)
        await self._exercises.save(exercise=exercise)
        return exercise

    async def revise(
        self, *, user_id: UUID, exercise_id: UUID, name: str, category: Category, main: bool
    ) -> Exercise:
        exercise = await self._exercises.get(user_id=user_id, exercise_id=exercise_id)
        if exercise is None:
            raise NotFound
        exercise.revise(name=name, category=category, main=main)
        await self._exercises.save(exercise=exercise)
        for plan in await self._plans.list(user_id=user_id):
            changed = False
            for day in plan.days:
                if any(slot.exercise_id == exercise_id for slot in day.slots):
                    slots = tuple(
                        replace(slot, exercise_name=name, category=category, main=main)
                        if slot.exercise_id == exercise_id
                        else slot
                        for slot in day.slots
                    )
                    plan.replace_day(replace(day, slots=slots))
                    changed = True
            if changed:
                await self._plans.save(plan=plan)
        return exercise

    async def remove(self, *, user_id: UUID, exercise_id: UUID) -> None:
        exercise = await self._exercises.get(user_id=user_id, exercise_id=exercise_id)
        if exercise is None:
            raise NotFound
        training_sessions = await self._training_sessions.list(user_id=user_id)
        if any(
            slot.exercise_id == exercise_id
            for training_session in training_sessions
            for slot in training_session.slots
        ):
            exercise.archive()
            await self._exercises.save(exercise=exercise)
            return
        plans = await self._plans.list(user_id=user_id)
        if any(
            slot.exercise_id == exercise_id
            for plan in plans
            for day in plan.days
            for slot in day.slots
        ):
            raise Conflict("Remove this exercise from plan slots before deleting it")
        await self._exercises.delete(user_id=user_id, exercise_id=exercise_id)
