from fastapi_canon import Feature
from fastapi_canon.integrations.database import Tables

from .infrastructure.di import TrainingSessionProvider
from .infrastructure.orm import TrainingSessionRow
from .presentation.router import router

feature = Feature(
    name="training_sessions",
    providers=[TrainingSessionProvider],
    routers=[router],
    integrations=[Tables(TrainingSessionRow)],
)
