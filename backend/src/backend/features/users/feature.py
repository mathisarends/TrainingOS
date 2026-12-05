from fastapi_canon import Feature
from fastapi_canon.integrations.database import Tables

from .infrastructure.di import UserProvider
from .infrastructure.orm import UserRow
from .presentation.router import router

feature = Feature(
    name="users", providers=[UserProvider], routers=[router], integrations=[Tables(UserRow)]
)
