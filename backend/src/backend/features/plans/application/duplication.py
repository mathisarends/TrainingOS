from dataclasses import replace
from datetime import date
from uuid import UUID, uuid4

from backend.features.plans.domain import Plan


def duplicate_plan(source: Plan, *, user_id: UUID, title: str, start_date: date) -> Plan:
    days = tuple(
        replace(
            day,
            id=uuid4(),
            exercises=tuple(replace(exercise, id=uuid4()) for exercise in day.exercises),
        )
        for day in source.days
    )
    return Plan(
        id=uuid4(),
        user_id=user_id,
        title=title,
        start_date=start_date,
        weeks=source.weeks,
        days=days,
        recommendations=source.recommendations,
        progression_increment=source.progression_increment,
        deload=source.deload,
    )
