from datetime import date
from typing import Annotated

from fastapi import Query
from fastapi_canon import APIRouter, Inject

from backend.features.auth.presentation import CurrentUser
from backend.features.statistics.application import StatisticsQuery
from backend.platform.api.router import protected_errors

from .schemas import StatisticsResponse

router = APIRouter(prefix="/statistics", tags=["statistics"], policy=protected_errors)


@router.get(
    "", operation_id="get_training_statistics", status_code=200, response_model=StatisticsResponse
)
async def get_statistics(
    user: CurrentUser,
    statistics_query: Inject[StatisticsQuery],
    weeks: Annotated[int, Query(ge=1, le=104)] = 9,
    through: date | None = None,
) -> StatisticsResponse:
    result = await statistics_query.get(
        user_id=user.id, preferences=user.preferences, weeks=weeks, through=through
    )
    return StatisticsResponse.model_validate(result, from_attributes=True)
