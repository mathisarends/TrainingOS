from datetime import UTC, date, datetime
from decimal import Decimal
from types import NoneType
from uuid import UUID

import pytest
import sqlalchemy as sa
from fastapi_canon.integrations.database import AlembicMigrations
from sqlalchemy.ext.asyncio import AsyncEngine
from sqlmodel.ext.asyncio.session import AsyncSession

from backend.features.auth.infrastructure.repository import SqlAuthRepository
from backend.features.plans.infrastructure.repository import SqlPlanRepository
from backend.features.training_sessions.infrastructure.repository import (
    SqlTrainingSessionRepository,
)
from backend.features.users.domain import EffortScale, WeightUnit
from backend.features.users.infrastructure.repository import (  # smelt: ignore[api/forbidden-module-import] -- Verify the SQL adapter against migrated data.
    SqlUserRepository,
)
from tests.support import open_engine

pytestmark = pytest.mark.integration

USER_ID, EXERCISE_ID, PLAN_ID, DAY_ID, SLOT_ID, TRAINING_SESSION_ID = (
    UUID(int=value) for value in range(1, 7)
)
NOW = datetime(2026, 10, 25, 12, tzinfo=UTC)
PRESCRIPTION = {"week": 1, "sets": 3, "reps": 5, "target_rpe": "8", "note": "Retain this"}
SLOT = {
    "id": str(SLOT_ID),
    "exercise_id": str(EXERCISE_ID),
    "exercise_name": "Squat",
    "category": "squat",
    "main": True,
    "rest_seconds": 180,
}
LEGACY_PREFERENCES = {
    "unit": "lb",
    "rounding_step": "5",
    "effort_scale": "rir",
    "target_weight_kg": "85",
    "timezone": "Europe/Berlin",
}
LEGACY_PLAN = {
    "id": str(PLAN_ID),
    "athlete_id": str(USER_ID),
    "title": "Original",
    "start_date": "2026-10-25",
    "weeks": 1,
    "status": "active",
    "recommendations": True,
    "revision": 7,
    "days": [
        {
            "id": str(DAY_ID),
            "name": "A",
            "weekday": 0,
            "slots": [SLOT | {"prescriptions": [PRESCRIPTION]}],
        }
    ],
}
LEGACY_SET = {
    "id": str(UUID(int=20)),
    "weight_kg": "100.25",
    "reps": 5,
    "rpe": "8",
    "recorded_at": NOW.isoformat(),
}
LEGACY_SESSION = {
    "plan_title": "Original",
    "day_name": "A",
    "started_at": NOW.isoformat(),
    "ended_at": None,
    "rest_ends_at": NOW.isoformat(),
    "slots": [SLOT | {"prescription": PRESCRIPTION, "skipped": False, "sets": [LEGACY_SET]}],
}
LEGACY_OWNED_ROWS = {
    "auth_identities": {
        "id": UUID(int=21),
        "issuer": "https://accounts.google.com",
        "subject": "legacy-user",
    },
    "auth_sessions": {"token_hash": "legacy-session", "expires_at": NOW},
    "exercises": {
        "id": EXERCISE_ID,
        "name": "Squat",
        "category": "squat",
        "main": True,
        "archived": False,
    },
    "plans": {"id": PLAN_ID, "status": "active", "payload": LEGACY_PLAN},
    "plan_templates": {"token_hash": "legacy-template", "payload": LEGACY_PLAN},
    "training_sessions": {
        "id": TRAINING_SESSION_ID,
        "plan_id": PLAN_ID,
        "day_id": DAY_ID,
        "week": 1,
        "started_at": NOW,
        "ended_at": None,
        "payload": LEGACY_SESSION,
    },
    "bodyweights": {
        "id": UUID(int=22),
        "date": date(2026, 10, 25),
        "weight_kg": Decimal("80.5"),
    },
}
COLUMN_TYPES = {
    UUID: sa.Uuid(),
    dict: sa.JSON(),
    datetime: sa.DateTime(timezone=True),
    NoneType: sa.DateTime(timezone=True),
    date: sa.Date(),
    bool: sa.Boolean(),
    int: sa.Integer(),
    Decimal: sa.Numeric(16, 8),
    str: sa.String(),
}


async def test_rename_preserves_existing_user_training_and_template_data(
    database_url: str, database_migrations: tuple[AlembicMigrations, AsyncEngine]
) -> None:
    migrations, engine = database_migrations
    await migrations.downgrade(engine, "0001")
    await _seed_published_schema(database_url)
    await migrations.upgrade(engine)
    await migrations.check(engine)
    await _assert_migrated(database_url)
    assert await _stored_days(database_url) == LEGACY_PLAN["days"]
    await migrations.downgrade(engine, "0001")
    await migrations.upgrade(engine)
    await _assert_migrated(database_url)
    assert await _stored_days(database_url) == LEGACY_PLAN["days"]


async def _seed_published_schema(database_url: str) -> None:
    accounts = sa.table("athletes", sa.column("id", sa.Uuid()), sa.column("preferences", sa.JSON()))
    async with open_engine(database_url) as engine, engine.begin() as connection:
        await connection.execute(
            accounts.insert().values(id=USER_ID, preferences=LEGACY_PREFERENCES)
        )
        for name, values in LEGACY_OWNED_ROWS.items():
            columns = [sa.column(key, COLUMN_TYPES[type(value)]) for key, value in values.items()]
            table = sa.table(name, sa.column("athlete_id", sa.Uuid()), *columns)
            await connection.execute(table.insert().values(athlete_id=USER_ID, **values))


async def _assert_migrated(database_url: str) -> None:
    async with open_engine(database_url) as engine, AsyncSession(engine) as sql_session:
        await _assert_user(sql_session)
        await _assert_training_session(sql_session)
        await _assert_owners(sql_session)
        await _assert_plan(sql_session)
        await sql_session.commit()


async def _stored_days(database_url: str) -> list[dict]:
    plans = sa.table("plans", sa.column("user_id", sa.Uuid()), sa.column("payload", sa.JSON()))
    query = sa.select(plans.c.payload).where(plans.c.user_id == USER_ID)
    async with open_engine(database_url) as engine, engine.connect() as connection:
        payload = (await connection.execute(query)).scalar_one()
    return payload["days"]


async def _assert_user(sql_session: AsyncSession) -> None:
    user = await SqlUserRepository(sql_session).get(user_id=USER_ID)
    assert user is not None and user.id == USER_ID
    assert user.preferences.unit == WeightUnit.LB
    assert user.preferences.effort_scale == EffortScale.RIR
    assert user.preferences.rounding_step == Decimal(5)
    login = await SqlAuthRepository(sql_session).get_session(token_hash="legacy-session")
    assert login is not None and login.user_id == USER_ID


async def _assert_plan(sql_session: AsyncSession) -> None:
    plans = SqlPlanRepository(sql_session)
    plan = await plans.get(user_id=USER_ID, plan_id=PLAN_ID)
    assert plan is not None and plan.user_id == USER_ID and plan.revision == 7
    assert plan.days[0].exercises[0].id == SLOT_ID
    assert plan.days[0].exercises[0].weekly_targets[0].note == "Retain this"
    template = await plans.template(token_hash="legacy-template")
    assert template is not None and template.user_id == USER_ID
    await plans.save(plan=plan)


async def _assert_training_session(sql_session: AsyncSession) -> None:
    training_session = await SqlTrainingSessionRepository(sql_session).get(
        user_id=USER_ID, training_session_id=TRAINING_SESSION_ID
    )
    assert training_session is not None and training_session.user_id == USER_ID
    assert training_session.slots[0].id == SLOT_ID
    assert training_session.slots[0].sets[0].weight_kg == Decimal("100.25")
    assert training_session.rest_ends_at == NOW


async def _assert_owners(sql_session: AsyncSession) -> None:
    for name in LEGACY_OWNED_ROWS.keys() - {"bodyweights"}:
        table = sa.table(name, sa.column("user_id", sa.Uuid()))
        owners = (await sql_session.exec(sa.select(table.c.user_id))).all()
        assert [row[0] for row in owners] == [USER_ID], name
