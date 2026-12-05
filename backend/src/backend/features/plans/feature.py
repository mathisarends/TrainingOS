from fastapi_canon import Feature
from fastapi_canon.integrations.database import Tables

from .infrastructure.di import PlanProvider
from .infrastructure.orm import PlanRow, TemplateRow
from .presentation.router import router, templates_router

feature = Feature(
    name="plans",
    providers=[PlanProvider],
    routers=[router, templates_router],
    integrations=[Tables(PlanRow, TemplateRow)],
)
