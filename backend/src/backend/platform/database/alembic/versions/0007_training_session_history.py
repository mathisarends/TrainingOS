"""Index session history by owner and normalize SQLite time lookup columns."""

from collections.abc import Sequence
from datetime import UTC, datetime

import sqlalchemy as sa
from alembic import op

revision: str = "0007"
down_revision: str | None = "0006"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    connection = op.get_bind()
    if connection.dialect.name == "sqlite":
        # SQLite previously dropped offsets in the relational columns. The captured
        # ISO timestamps in the payload retain the actual instant.
        sessions = sa.table(
            "training_sessions",
            sa.column("id", sa.Uuid()),
            sa.column("user_id", sa.Uuid()),
            sa.column("payload", sa.JSON()),
            sa.column("started_at", sa.DateTime()),
            sa.column("ended_at", sa.DateTime()),
        )
        for session_id, user_id, payload in connection.execute(
            sa.select(sessions.c.id, sessions.c.user_id, sessions.c.payload)
        ):
            start = datetime.fromisoformat(payload["started_at"])
            end = datetime.fromisoformat(payload["ended_at"]) if payload["ended_at"] else None
            connection.execute(
                sessions.update()
                .where(sessions.c.id == session_id, sessions.c.user_id == user_id)
                .values(
                    started_at=start.astimezone(UTC), ended_at=end.astimezone(UTC) if end else None
                )
            )
    op.create_index(
        "ix_training_session_history", "training_sessions", ["user_id", "started_at", "id"]
    )


def downgrade() -> None:
    op.drop_index("ix_training_session_history", table_name="training_sessions")
