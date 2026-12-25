from dataclasses import dataclass
from uuid import UUID

from backend.features.auth.domain import AuthRepository, CredentialRepository, ExternalIdentity
from backend.features.exercises.domain import (
    CategoryDefaults,
    Exercise,
    ExerciseRepository,
    resolve_defaults,
)
from backend.features.plans.domain import Plan, PlanRepository
from backend.features.training_sessions.domain import TrainingSession, TrainingSessionRepository
from backend.features.users.domain import Preferences, User, UserRepository
from backend.shared import NotFound


@dataclass(frozen=True, slots=True)
class AccountExport:
    user: User
    exercises: tuple[Exercise, ...]
    plans: tuple[Plan, ...]
    training_sessions: tuple[TrainingSession, ...]
    identities: tuple[ExternalIdentity, ...]
    shared_templates: tuple[Plan, ...]
    category_defaults: tuple[CategoryDefaults, ...]
    login_email: str | None


class UserService:
    def __init__(
        self,
        user_repository: UserRepository,
        exercise_repository: ExerciseRepository,
        plan_repository: PlanRepository,
        training_session_repository: TrainingSessionRepository,
        auth_repository: AuthRepository,
        credentials: CredentialRepository,
    ) -> None:
        self._users: UserRepository = user_repository
        self._exercises: ExerciseRepository = exercise_repository
        self._plans: PlanRepository = plan_repository
        self._training_sessions: TrainingSessionRepository = training_session_repository
        self._auth: AuthRepository = auth_repository
        self._credentials: CredentialRepository = credentials

    async def configure(self, *, user_id: UUID, preferences: Preferences) -> User:
        user = await self._users.get(user_id=user_id)
        if user is None:
            raise NotFound
        user.configure(preferences)
        await self._users.save(user=user)
        return user

    async def delete(self, *, user_id: UUID) -> None:
        await self._users.delete(user_id=user_id)

    async def export(self, *, user_id: UUID) -> AccountExport:
        user = await self._users.get(user_id=user_id)
        if user is None:
            raise NotFound
        exercises = await self._exercises.list(user_id=user_id)
        plans = await self._plans.list(user_id=user_id)
        training_sessions = await self._training_sessions.list(user_id=user_id)
        identities = await self._auth.identities(user_id=user_id)
        shared_templates = await self._plans.templates(user_id=user_id)
        stored_defaults = await self._exercises.list_defaults(user_id=user_id)
        login_email = await self._credentials.login_email(user_id=user_id)
        return AccountExport(
            user=user,
            exercises=tuple(exercises),
            plans=tuple(plans),
            training_sessions=tuple(training_sessions),
            identities=tuple(identities),
            shared_templates=tuple(shared_templates),
            category_defaults=tuple(resolve_defaults(stored_defaults)),
            login_email=login_email,
        )
