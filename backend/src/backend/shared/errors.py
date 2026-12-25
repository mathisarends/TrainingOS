class NotFound(Exception):
    pass


class Conflict(Exception):
    pass


class InvalidInput(Exception):
    pass


class AuthenticationRequired(Exception):
    pass


class Forbidden(Exception):
    pass


class ProviderUnavailable(Exception):
    pass


class RateLimited(Exception):
    pass
