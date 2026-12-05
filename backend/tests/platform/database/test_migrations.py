import pytest
from alembic.runtime.migration import MigrationContext
from fastapi_canon.integrations.database import AlembicMigrations
from sqlalchemy.ext.asyncio import AsyncEngine

from backend.app import create_app

pytestmark = pytest.mark.integration


async def test_migration_matches_metadata_and_supports_round_trip(
    database_migrations: tuple[AlembicMigrations, AsyncEngine],
) -> None:
    migrations, engine = database_migrations
    async with engine.connect() as connection:
        heads = await connection.run_sync(
            lambda conn: MigrationContext.configure(conn).get_current_heads()
        )
    assert heads
    await migrations.check(engine)
    await migrations.downgrade(engine, "base")
    await migrations.upgrade(engine)
    async with engine.connect() as connection:
        restored_heads = await connection.run_sync(
            lambda conn: MigrationContext.configure(conn).get_current_heads()
        )
    assert restored_heads == heads
    await migrations.check(engine)


async def test_app_rejects_pending_migrations(
    database_migrations: tuple[AlembicMigrations, AsyncEngine],
) -> None:
    migrations, engine = database_migrations
    await migrations.downgrade(engine, "0004")

    app = create_app()
    with pytest.raises(RuntimeError, match="Database migrations are pending or incompatible"):
        async with app.router.lifespan_context(app):
            pytest.fail("The application started before the database was migrated")
