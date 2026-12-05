import asyncio

import pytest
from alembic import command

from backend.app import create_app
from backend.platform.database.migrations import migration_config

pytestmark = pytest.mark.integration


def test_migration_matches_metadata_and_supports_round_trip(database_url: str) -> None:
    config = migration_config()
    command.check(config)
    command.downgrade(config, "base")
    command.upgrade(config, "head")
    command.check(config)


async def test_app_rejects_pending_migrations(database_url: str) -> None:
    await asyncio.to_thread(command.downgrade, migration_config(), "0004")

    app = create_app()
    with pytest.raises(RuntimeError, match="Database migrations are pending or incompatible"):
        async with app.router.lifespan_context(app):
            pytest.fail("The application started before the database was migrated")
