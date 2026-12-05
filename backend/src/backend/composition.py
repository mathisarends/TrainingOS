from dishka import Provider, Scope, provide
from fastapi.middleware.cors import CORSMiddleware
from fastapi_canon import APIRouter, Composition, ErrorOptions, Feature
from fastapi_canon.integrations.database import Database
from sqlmodel.ext.asyncio.session import AsyncSession
from starlette.middleware import Middleware

from .features.auth.feature import feature as auth
from .features.exercises.feature import feature as exercises
from .features.plans.feature import feature as plans
from .features.statistics.feature import feature as statistics
from .features.training_sessions.feature import feature as training_sessions
from .features.users.feature import feature as users
from .platform.database.migrations import MIGRATIONS
from .settings import AppSettings


class SettingsProvider(Provider):
    def __init__(self, settings: AppSettings) -> None:
        super().__init__(scope=Scope.APP)
        self._settings = settings

    @provide
    def settings(self) -> AppSettings:
        return self._settings


def create_composition(settings: AppSettings, *extra_features: Feature) -> Composition:
    return Composition(
        features=(
            Feature(name="settings", providers=[SettingsProvider(settings)]),
            auth,
            users,
            exercises,
            plans,
            training_sessions,
            statistics,
            *extra_features,
        ),
        router_factory=lambda: APIRouter(prefix="/api/v1"),
        errors=ErrorOptions(type_base="urn:trainingos:problem"),
        integrations=[
            Database(
                url=settings.database_url,
                session_class=AsyncSession,
                engine_options={"pool_pre_ping": True},
                migrations=MIGRATIONS,
            ),
        ],
        outer_middleware=[
            Middleware(
                CORSMiddleware,
                allow_origins=settings.allowed_origins,
                allow_credentials=True,
                allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
                allow_headers=["Authorization", "Content-Type"],
            ),
        ],
    )
