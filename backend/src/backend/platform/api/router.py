from fastapi_canon import RouterPolicy

from .errors import authentication_required, conflict, forbidden, invalid_input, not_found

protected_errors = RouterPolicy(
    raises=[authentication_required, not_found, conflict, invalid_input, forbidden],
)
