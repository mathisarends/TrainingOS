from fastapi_canon import Feature
from fastapi_canon.integrations.database import Tables

from .infrastructure.di import ExerciseProvider
from .infrastructure.orm import CategoryDefaultsRow, ExerciseRow
from .presentation.router import router

feature = Feature(
    name="exercises",
    providers=[ExerciseProvider],
    routers=[router],
    integrations=[Tables(ExerciseRow, CategoryDefaultsRow)],
)
