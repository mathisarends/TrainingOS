import httpx
import pytest
from fastapi_canon import APIRouter, Feature, Inject

from backend.app import create_app
from backend.features.auth.presentation import CurrentUser
from backend.features.exercises.application import ExerciseService
from backend.features.exercises.domain import Category
from backend.platform.api.router import protected_errors
from backend.shared import Conflict
from tests.fakes import GoogleTestProvider
from tests.support import sign_in

pytestmark = pytest.mark.integration


@pytest.mark.parametrize(
    ("fail_in_handler", "status", "code"),
    [(True, 409, "state_conflict"), (False, 500, "internal_server_error")],
)
async def test_failed_request_rolls_back_already_flushed_writes(
    database_url: str, fail_in_handler: bool, status: int, code: str
) -> None:
    router = APIRouter(prefix="/scope-probe", tags=["test"], policy=protected_errors)

    @router.post("", operation_id="test_rollback_probe", status_code=201, response_model=int)
    async def failing_write(
        user: CurrentUser, exercise_service: Inject[ExerciseService], fail_in_handler: bool
    ) -> str:
        await exercise_service.create(
            user_id=user.id, name="Must roll back", category=Category.BACK, main=False
        )
        if fail_in_handler:
            raise Conflict("Deliberate failure after database flush")
        return "Invalid integer response"

    application = create_app(
        Feature(name="scope-probe", routers=[router]),
        provider_overrides=(GoogleTestProvider,),
    )
    async with application.router.lifespan_context(application):
        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=application),
            base_url="http://test",
            headers={"Origin": "http://localhost:5173"},
        ) as browser:
            await sign_in(browser)
            before = (await browser.get("/api/v1/exercises")).json()
            failed = await browser.post(
                "/api/v1/scope-probe", params={"fail_in_handler": str(fail_in_handler).lower()}
            )
            assert failed.status_code == status
            assert failed.headers["Content-Type"] == "application/problem+json"
            assert failed.json()["code"] == code
            assert (await browser.get("/api/v1/exercises")).json() == before
