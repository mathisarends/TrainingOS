from pydantic import TypeAdapter

from backend.features.users.domain import Preferences

preferences_adapter = TypeAdapter(Preferences)
