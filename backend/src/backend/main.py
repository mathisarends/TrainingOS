import argparse

import uvicorn
from fastapi_canon.integrations.database.cli import main as database_command

from .settings import AppSettings


def main() -> None:
    settings = AppSettings()
    # OAuth callback query strings contain credentials; do not write them to access logs.
    uvicorn.run("backend.app:app", host=settings.host, port=settings.port, access_log=False)


def migrate() -> None:
    parser = argparse.ArgumentParser(description="Apply TrainingOS database migrations")
    parser.add_argument("revision", nargs="?", default="head")
    args = parser.parse_args()
    raise SystemExit(database_command(["--database", "backend.app:app", "upgrade", args.revision]))


if __name__ == "__main__":
    main()
