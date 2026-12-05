import argparse
from pathlib import Path

from alembic import command
from alembic.config import Config
from fastapi_canon.integrations.database import AlembicMigrations
from sqlmodel import SQLModel

from backend.platform.database import orm
from backend.settings import AppSettings

_ = orm  # Register the application tables for Alembic and the startup schema check.
MIGRATIONS = AlembicMigrations(
    directory=Path(__file__).with_name("alembic"),
    metadata=SQLModel.metadata,
)


def migration_config() -> Config:
    config = Config()
    config.set_main_option("script_location", str(MIGRATIONS.directory).replace("%", "%%"))
    config.set_main_option("sqlalchemy.url", AppSettings().database_url.replace("%", "%%"))
    return config


def main() -> None:
    parser = argparse.ArgumentParser(description="Apply TrainingOS database migrations")
    parser.add_argument("revision", nargs="?", default="head")
    args = parser.parse_args()
    command.upgrade(migration_config(), args.revision)
