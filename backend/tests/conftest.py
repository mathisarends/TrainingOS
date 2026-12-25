import asyncio
import os
from collections.abc import AsyncIterator, Iterator
from contextlib import asynccontextmanager
from pathlib import Path
from uuid import uuid4

import asyncpg
import httpx
import pytest
from fastapi import FastAPI
from fastapi_canon.integrations.database import AlembicMigrations
from fastapi_canon.integrations.database.database import installed_database
from sqlalchemy.engine import make_url
from sqlalchemy.ext.asyncio import AsyncEngine, create_async_engine

from backend.app import create_app
from tests.fakes import GoogleTestProvider
from tests.support import sign_in


@pytest.fixture
def database_url(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Iterator[str]:
    url = f"sqlite+aiosqlite:///{tmp_path / 'trainingos.db'}"
    postgres_url = os.environ.get("TRAININGOS_TEST_POSTGRES_URL")
    database_name = (
        "trainingos_test_" + uuid4().hex
    )  # smelt: ignore[tests/nondeterministic-data] -- Parallel tests need isolated database names.
    if postgres_url:
        parsed = make_url(postgres_url)
        if parsed.database is None or "test" not in parsed.database:
            raise ValueError(
                "The PostgreSQL test URL must point to an explicitly named test database"
            )

        async def create_database() -> None:
            connection = await asyncpg.connect(
                postgres_url.replace("postgresql+asyncpg:", "postgresql:")
            )
            try:
                await connection.execute(f'CREATE DATABASE "{database_name}"')
            finally:
                await connection.close()

        asyncio.run(create_database())
        url = parsed.set(database=database_name).render_as_string(hide_password=False)
    monkeypatch.setenv("TRAININGOS_DATABASE_URL", url)
    monkeypatch.setenv("TRAININGOS_ENVIRONMENT", "local")
    monkeypatch.setenv("TRAININGOS_SECURE_COOKIES", "false")
    monkeypatch.setenv("TRAININGOS_ALLOWED_ORIGINS", '["http://localhost:5173"]')

    async def upgrade() -> None:
        async with _open_migrations() as (migrations, engine):
            await migrations.upgrade(engine)

    try:
        asyncio.run(upgrade())
        yield url
    finally:
        if postgres_url:

            async def drop_database() -> None:
                connection = await asyncpg.connect(
                    postgres_url.replace("postgresql+asyncpg:", "postgresql:")
                )
                try:
                    await connection.execute(f'DROP DATABASE "{database_name}" WITH (FORCE)')
                finally:
                    await connection.close()

            asyncio.run(drop_database())


@pytest.fixture
async def database_migrations(
    database_url: str,
) -> AsyncIterator[tuple[AlembicMigrations, AsyncEngine]]:
    async with _open_migrations() as target:
        yield target


@pytest.fixture
async def database_engine(database_url: str) -> AsyncIterator[AsyncEngine]:
    engine = create_async_engine(database_url)
    yield engine
    await engine.dispose()


@pytest.fixture
async def app(database_url: str) -> AsyncIterator[FastAPI]:
    application = create_app(provider_overrides=(GoogleTestProvider,))
    async with application.router.lifespan_context(application):
        yield application


@pytest.fixture
async def client(app: FastAPI) -> AsyncIterator[httpx.AsyncClient]:
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app),
        base_url="http://test",
        headers={"Origin": "http://localhost:5173"},
    ) as client:
        await sign_in(client)
        yield client


@pytest.fixture
async def other_client(app: FastAPI) -> AsyncIterator[httpx.AsyncClient]:
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app),
        base_url="http://test",
        headers={"Origin": "http://localhost:5173"},
    ) as client:
        await sign_in(client, "user-b")
        yield client


@asynccontextmanager
async def _open_migrations() -> AsyncIterator[tuple[AlembicMigrations, AsyncEngine]]:
    installed = installed_database(create_app())
    assert installed is not None and installed.migrations is not None
    async with installed.database.open_engine() as engine:
        yield installed.migrations, engine
