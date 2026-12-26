from dishka import Provider
from fastapi import FastAPI
from fastapi_canon import APIRouter, Feature

from .composition import create_composition
from .platform.api import HealthResponse
from .settings import AppSettings

router = APIRouter(tags=["system"])


@router.get("/health", operation_id="get_health", status_code=200)
async def health() -> HealthResponse:
    return HealthResponse()


# smelt: ignore-next[visibility/prefer-private-symbol] -- Tests build the app with their own providers.
def create_app(
    *extra_features: Feature, provider_overrides: tuple[type[Provider], ...] = ()
) -> FastAPI:
    settings = AppSettings()
    application = FastAPI(
        title="TrainingOS API",
        version="0.1.0",
        summary="Plan, record and progressively overload strength training.",
    )

    application.include_router(router)
    composition = create_composition(settings, *extra_features)
    if provider_overrides:
        composition = composition.override(*provider_overrides)
    return composition.build(application)


app = create_app()
