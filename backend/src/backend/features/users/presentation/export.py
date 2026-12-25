from typing import Literal

from backend.features.exercises.presentation.mapper import (
    to_defaults_response,
    to_response as exercise_response,
)
from backend.features.exercises.presentation.schemas import (
    CategoryDefaultsResponse,
    ExerciseResponse,
)
from backend.features.plans.presentation.mapper import to_response as plan_response
from backend.features.plans.presentation.schemas import PlanResponse
from backend.features.training_sessions.presentation.mapper import (
    to_response as training_session_response,
)
from backend.features.training_sessions.presentation.schemas import TrainingSessionResponse
from backend.features.users.application import AccountExport
from backend.platform.api import Schema

from .mapper import to_response
from .schemas import UserResponse


class IdentityExportResponse(Schema):
    issuer: str
    subject: str


class AccountExportResponse(Schema):
    format_version: Literal[3] = 3
    user: UserResponse
    exercises: list[ExerciseResponse]
    plans: list[PlanResponse]
    training_sessions: list[TrainingSessionResponse]
    identities: list[IdentityExportResponse]
    shared_templates: list[PlanResponse]
    category_defaults: list[CategoryDefaultsResponse]
    login_email: str | None


def to_export_response(export: AccountExport) -> AccountExportResponse:
    preferences = export.user.preferences
    exercises = [exercise_response(item) for item in export.exercises]
    plans = [plan_response(item, preferences) for item in export.plans]
    training_sessions = [
        training_session_response(item, preferences) for item in export.training_sessions
    ]
    identities = [
        IdentityExportResponse(issuer=item.issuer, subject=item.subject)
        for item in export.identities
    ]
    shared_templates = [plan_response(item, preferences) for item in export.shared_templates]
    category_defaults = [
        to_defaults_response(item, preferences) for item in export.category_defaults
    ]
    return AccountExportResponse(
        user=to_response(export.user),
        exercises=exercises,
        plans=plans,
        training_sessions=training_sessions,
        identities=identities,
        shared_templates=shared_templates,
        category_defaults=category_defaults,
        login_email=export.login_email,
    )
