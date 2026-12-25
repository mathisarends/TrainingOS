from datetime import datetime
from uuid import UUID

import pytest
import sqlalchemy as sa
from fastapi_canon.integrations.database import AlembicMigrations
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncEngine

from tests.support import configured_plan, start_training_session

pytestmark = pytest.mark.integration


async def test_history_window_finds_legacy_offset_timestamps_after_upgrade(
    client: AsyncClient, database_migrations: tuple[AlembicMigrations, AsyncEngine]
) -> None:
    plan = await configured_plan(client)
    session = await start_training_session(client, plan)
    start = "2020-03-01T00:30:00+01:00"
    end = "2020-03-01T02:30:00+02:00"
    path = "/api/v1/training-sessions"
    corrected = await client.put(
        f"{path}/{session['id']}/times", json={"started_at": start, "ended_at": end}
    )
    assert corrected.status_code == 200
    user_id = UUID((await client.get("/api/v1/auth/me")).json()["id"])
    migrations, engine = database_migrations
    await migrations.downgrade(engine, "0006")
    rows = sa.table(
        "training_sessions",
        sa.column("id", sa.Uuid()),
        sa.column("user_id", sa.Uuid()),
        sa.column("started_at", sa.DateTime(timezone=True)),
        sa.column("ended_at", sa.DateTime(timezone=True)),
    )
    async with engine.begin() as connection:
        legacy_values = {
            "started_at": datetime.fromisoformat(start),
            "ended_at": datetime.fromisoformat(end),
        }
        await connection.execute(
            rows.update()
            .where(rows.c.id == UUID(session["id"]), rows.c.user_id == user_id)
            .values(legacy_values)
        )
    await migrations.upgrade(engine)
    history = await client.get(path, params={"started_before": "2020-03-01T00:00:00Z"})
    assert [row["id"] for row in history.json()["items"]] == [session["id"]]
    calendar = (await client.get(f"/api/v1/plans/{plan['id']}/calendar")).json()
    assert calendar["occurrences"][1]["estimated_duration_seconds"] == 3600
