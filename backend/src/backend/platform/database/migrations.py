from pathlib import Path

from fastapi_canon.integrations.database import AlembicMigrations

MIGRATIONS = AlembicMigrations(directory=Path(__file__).with_name("alembic"))
