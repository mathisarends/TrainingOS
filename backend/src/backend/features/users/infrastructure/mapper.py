from typing import cast

from pydantic import TypeAdapter

from backend.features.users.domain import Preferences, User

from .orm import UserRow

_preferences_adapter = TypeAdapter(Preferences)


def user_to_row(user: User) -> UserRow:
    preferences = cast(
        dict[str, str | None], _preferences_adapter.dump_python(user.preferences, mode="json")
    )
    return UserRow(id=user.id, preferences=preferences)


def user_from_row(row: UserRow) -> User:
    return User(id=row.id, preferences=_preferences_adapter.validate_python(row.preferences))
