from dishka import Provider, Scope, provide

from backend.features.plans.application import (
    NextTrainingQuery,
    PlanCalendarQuery,
    PlanService,
    PlanTemplates,
)
from backend.features.plans.domain import PlanRepository

from .repository import SqlPlanRepository


class PlanProvider(Provider):
    scope = Scope.REQUEST
    repository = provide(SqlPlanRepository, provides=PlanRepository)
    service = provide(PlanService)
    next_training = provide(NextTrainingQuery)
    calendar = provide(PlanCalendarQuery)
    templates = provide(PlanTemplates)
