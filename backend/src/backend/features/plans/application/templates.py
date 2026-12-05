import hashlib
import secrets
from dataclasses import replace
from datetime import date
from uuid import UUID, uuid4

from backend.features.exercises.domain import Exercise, ExerciseRepository
from backend.features.plans.domain import Plan, PlannedExercise, PlanRepository
from backend.shared import NotFound

from .duplication import duplicate_plan


class PlanTemplates:
    def __init__(
        self, plan_repository: PlanRepository, exercise_repository: ExerciseRepository
    ) -> None:
        self._plans: PlanRepository = plan_repository
        self._exercises: ExerciseRepository = exercise_repository

    async def share(self, *, user_id: UUID, plan_id: UUID) -> str:
        plan = await self._plans.get(user_id=user_id, plan_id=plan_id)
        if plan is None:
            raise NotFound
        token = secrets.token_urlsafe(32)
        await self._plans.share(
            user_id=user_id, token_hash=hashlib.sha256(token.encode()).hexdigest(), plan=plan
        )
        return token

    async def revoke_share(self, *, user_id: UUID, token: str) -> None:
        await self._plans.revoke(
            user_id=user_id, token_hash=hashlib.sha256(token.encode()).hexdigest()
        )

    async def import_template(
        self, *, user_id: UUID, token: str, title: str, start_date: date
    ) -> Plan:
        template = await self._plans.template(token_hash=hashlib.sha256(token.encode()).hexdigest())
        if template is None:
            raise NotFound
        plan = duplicate_plan(template, user_id=user_id, title=title, start_date=start_date)
        catalog = await self._exercises.list(user_id=user_id)
        mapped: dict[UUID, Exercise] = {}
        for day in plan.days:
            exercises: list[PlannedExercise] = []
            for planned in day.exercises:
                if planned.exercise_id not in mapped:
                    exercise = next(
                        (
                            item
                            for item in catalog
                            if not item.archived
                            and item.catalog_key == planned.catalog_key
                            and item.name == planned.exercise_name
                            and item.category == planned.category
                            and item.main == planned.main
                        ),
                        None,
                    )
                    if exercise is None:
                        exercise = Exercise(
                            id=uuid4(),
                            user_id=user_id,
                            name=planned.exercise_name,
                            catalog_key=planned.catalog_key,
                            category=planned.category,
                            main=planned.main,
                        )
                        await self._exercises.save(exercise=exercise)
                        catalog.append(exercise)
                    mapped[planned.exercise_id] = exercise
                exercises.append(replace(planned, exercise_id=mapped[planned.exercise_id].id))
            plan.replace_day(replace(day, exercises=tuple(exercises)))
        await self._plans.save(plan=plan)
        return plan
