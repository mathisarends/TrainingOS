from typing import Annotated

from fastapi import Depends, Request
from fastapi_canon import Inject

from backend.features.auth.application import AuthService
from backend.features.users.domain import User

from .cookies import AuthCookies


async def get_current_user(
    request: Request, auth_service: Inject[AuthService], auth_cookies: Inject[AuthCookies]
) -> User:
    auth_cookies.verify_origin(request)
    return await auth_service.current(token=auth_cookies.token(request))


type CurrentUser = Annotated[User, Depends(get_current_user)]
