from collections.abc import Callable, Iterator
from copy import copy
from dataclasses import dataclass, replace
from datetime import date, timedelta
from decimal import Decimal
from enum import StrEnum
from typing import Self
from uuid import UUID

from backend.features.exercises.domain import CatalogKey, Category
from backend.shared import Aggregate, Conflict, InvalidInput, NotFound

from .progression import Progression
from .targets import ExerciseTargets


class PlanStatus(StrEnum):
    DRAFT = "draft"
    ACTIVE = "active"
    ENDED = "ended"
    ARCHIVED = "archived"


@dataclass(frozen=True, slots=True)
class PlannedExercise:
    id: UUID
    exercise_id: UUID
    exercise_name: str
    category: Category
    main: bool
    rest_seconds: int
    weekly_targets: tuple[ExerciseTargets, ...] = ()
    catalog_key: CatalogKey | None = None
    manual_weeks: tuple[int, ...] = ()

    def targets_for_week(self, week: int) -> ExerciseTargets:
        for item in self.weekly_targets:
            if item.week == week:
                return item
        raise Conflict("A prescription is missing for this week")


@dataclass(frozen=True, slots=True)
class TrainingDay:
    id: UUID
    name: str
    weekday: int
    exercises: tuple[PlannedExercise, ...] = ()

    def includes(self, exercise_id: UUID) -> bool:
        return any(exercise.exercise_id == exercise_id for exercise in self.exercises)


@dataclass(frozen=True, slots=True)
class ScheduledDay:
    week: int
    day: TrainingDay
    date: date


class Plan(Aggregate):
    def __init__(  # smelt: ignore[complexity/excess-constructor-parameters] -- Storage restores every field by name.  # noqa: E501
        self,
        *,
        user_id: UUID,
        title: str,
        start_date: date,
        weeks: int,
        days: tuple[TrainingDay, ...],
        status: PlanStatus = PlanStatus.DRAFT,
        recommendations: bool = True,
        revision: int = 1,
        progression_increment: Decimal | None = None,
        deload: bool = False,
        ended_on: date | None = None,
        id: UUID,
    ) -> None:
        super().__init__(id=id)
        if not 1 <= weeks <= 104 or not days:
            raise InvalidInput("A plan needs 1 to 104 weeks and at least one training day")
        self._user_id = user_id
        self._title = title
        self._start_date = start_date
        self._weeks = weeks
        self._days = days
        self._status = status
        self._recommendations = recommendations
        self._revision = revision
        self._progression_increment = progression_increment
        self._deload = deload
        self._ended_on = ended_on

    @property
    def user_id(self) -> UUID:
        return self._user_id

    @property
    def title(self) -> str:
        return self._title

    @property
    def start_date(self) -> date:
        return self._start_date

    @property
    def weeks(self) -> int:
        return self._weeks

    @property
    def days(self) -> tuple[TrainingDay, ...]:
        return self._days

    @property
    def status(self) -> PlanStatus:
        return self._status

    @property
    def recommendations(self) -> bool:
        return self._recommendations

    @property
    def revision(self) -> int:
        return self._revision

    @property
    def progression_increment(self) -> Decimal | None:
        return self._progression_increment

    @property
    def deload(self) -> bool:
        return self._deload

    def schedule(self) -> Iterator[ScheduledDay]:
        days = sorted(self.days, key=lambda day: (day.weekday - self.start_date.weekday()) % 7)
        for week in range(1, self.weeks + 1):
            for day in days:
                offset = (week - 1) * 7 + (day.weekday - self.start_date.weekday()) % 7
                try:
                    scheduled_date = self.start_date + timedelta(days=offset)
                except OverflowError as exc:
                    raise InvalidInput("Schedule exceeds supported calendar dates") from exc
                yield ScheduledDay(week=week, day=day, date=scheduled_date)

    def includes(self, exercise_id: UUID) -> bool:
        return any(day.includes(exercise_id) for day in self.days)

    def day(self, day_id: UUID) -> TrainingDay:
        for day in self.days:
            if day.id == day_id:
                return day
        raise NotFound

    @property
    def ended_on(self) -> date | None:
        return self._ended_on

    def set_status(self, status: PlanStatus, on: date) -> None:
        if status in (PlanStatus.DRAFT, PlanStatus.ACTIVE):
            self._ended_on = None
        elif self._status == PlanStatus.ACTIVE:
            self._ended_on = on
        self._status = status
        self._revision += 1

    def configure(self, *, title: str, start_date: date, recommendations: bool) -> None:
        self._title = title
        self._start_date = start_date
        self._recommendations = recommendations
        self._revision += 1

    def replace_day(self, day: TrainingDay) -> None:
        self.day(day.id)
        self._days = tuple(day if item.id == day.id else item for item in self.days)
        self._revision += 1

    def add_exercise(self, *, day_id: UUID, exercise: PlannedExercise) -> None:
        day = self.day(day_id)
        self.replace_day(replace(day, exercises=(*day.exercises, exercise)))

    def reorder_exercises(self, *, day_id: UUID, exercise_ids: tuple[UUID, ...]) -> None:
        day = self.day(day_id)
        by_id = {exercise.id: exercise for exercise in day.exercises}
        if len(exercise_ids) != len(day.exercises) or set(exercise_ids) != by_id.keys():
            raise InvalidInput("Supply each existing slot exactly once")
        self.replace_day(replace(day, exercises=tuple(by_id[id] for id in exercise_ids)))

    def edit_day(self, *, day_id: UUID, name: str, weekday: int) -> None:
        self.replace_day(replace(self.day(day_id), name=name, weekday=weekday))

    def edit_exercise(
        self, *, day_id: UUID, planned_exercise_id: UUID, rest_seconds: int | None
    ) -> None:
        day = self.day(day_id)
        exercise = next((item for item in day.exercises if item.id == planned_exercise_id), None)
        if exercise is None:
            raise NotFound
        if rest_seconds is None:
            exercises = tuple(item for item in day.exercises if item.id != planned_exercise_id)
        else:
            updated = replace(exercise, rest_seconds=rest_seconds)
            exercises = tuple(updated if item.id == updated.id else item for item in day.exercises)
        self.replace_day(replace(day, exercises=exercises))

    def update_exercise_details(
        self,
        *,
        exercise_id: UUID,
        name: str,
        category: Category,
        main: bool,
        catalog_key: CatalogKey | None,
    ) -> bool:
        def update(exercise: PlannedExercise) -> PlannedExercise:
            if exercise.exercise_id != exercise_id:
                return exercise
            return replace(
                exercise,
                exercise_name=name,
                category=category,
                main=main,
                catalog_key=catalog_key,
            )

        return self._update_exercises(update)

    def set_targets(self, *, planned_exercise_id: UUID, targets: ExerciseTargets) -> None:
        if targets.week > self.weeks:
            raise InvalidInput("Week exceeds plan length")
        for day in self.days:
            for exercise in day.exercises:
                if exercise.id == planned_exercise_id:
                    updated = replace(
                        exercise,
                        manual_weeks=tuple(sorted({*exercise.manual_weeks, targets.week})),
                        weekly_targets=tuple(
                            sorted(
                                [
                                    item
                                    for item in exercise.weekly_targets
                                    if item.week != targets.week
                                ]
                                + [targets],
                                key=lambda item: item.week,
                            )
                        ),
                    )
                    self.replace_day(
                        replace(
                            day,
                            exercises=tuple(
                                updated if item.id == planned_exercise_id else item
                                for item in day.exercises
                            ),
                        )
                    )
                    return
        raise NotFound

    def copy_week(self, week: int) -> None:
        if not 1 <= week <= self.weeks:
            raise InvalidInput("Week exceeds plan length")
        self._replace_following_targets(
            week, lambda source, _main, week: replace(source, week=week)
        )

    def with_progression(self, *, increment: Decimal, deload: bool) -> Self:
        progression = Progression(weeks=self.weeks, increment=increment, deload=deload)
        plan: Self = copy(self)
        plan._replace_following_targets(
            1, lambda source, main, week: progression.targets(source, main=main, week=week)
        )
        if (increment, deload) != (plan.progression_increment, plan.deload):
            plan._progression_increment = increment
            plan._deload = deload
            plan._revision = self.revision + 1
        return plan

    def _replace_following_targets(
        self,
        from_week: int,
        generate: Callable[[ExerciseTargets, bool, int], ExerciseTargets],
    ) -> None:
        def update(exercise: PlannedExercise) -> PlannedExercise:
            source = exercise.targets_for_week(from_week)
            existing = tuple(item for item in exercise.weekly_targets if item.week <= from_week)
            following = tuple(
                generate(source, exercise.main, week)
                for week in range(from_week + 1, self.weeks + 1)
            )
            return replace(
                exercise,
                weekly_targets=existing + following,
                manual_weeks=tuple(w for w in exercise.manual_weeks if w <= from_week),
            )

        self._update_exercises(update)

    def _update_exercises(self, update: Callable[[PlannedExercise], PlannedExercise]) -> bool:
        days = tuple(
            replace(day, exercises=tuple(update(exercise) for exercise in day.exercises))
            for day in self.days
        )
        if days == self._days:
            return False
        self._days = days
        self._revision += 1
        return True
