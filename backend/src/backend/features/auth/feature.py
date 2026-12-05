from fastapi_canon import Feature
from fastapi_canon.integrations.database import Tables

from .infrastructure.di import AuthProvider
from .infrastructure.orm import AttemptRow, IdentityRow, LoginRow, PasswordCredentialRow
from .presentation.router import router

feature = Feature(
    name="auth",
    providers=[AuthProvider],
    routers=[router],
    integrations=[Tables(IdentityRow, PasswordCredentialRow, AttemptRow, LoginRow)],
)
