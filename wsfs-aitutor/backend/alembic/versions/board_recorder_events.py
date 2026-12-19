"""board_recorder_events: what the board recorder add-on keeps

Every change made to a whiteboard as it happened, and who made it
(`database/models/board_recorder.py`). Written by hand to match the model;
`alembic revision --autogenerate` against a database at this revision finds
nothing to add.

Revision ID: board_recorder_events
Revises: initial
Create Date: 2026-12-19 12:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
import sqlmodel
import sqlmodel.sql.sqltypes
from sqlalchemy.dialects import postgresql

revision: str = "board_recorder_events"
down_revision: Union[str, None] = "initial"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "board_recorder_events",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("workspace_id", sa.Uuid(), nullable=False),
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("client", sqlmodel.sql.sqltypes.AutoString(length=64), nullable=False),
        sa.Column("seq", sa.Integer(), nullable=False),
        sa.Column("path", sqlmodel.sql.sqltypes.AutoString(), nullable=False),
        sa.Column("kind", sqlmodel.sql.sqltypes.AutoString(length=16), nullable=False),
        sa.Column("by", sqlmodel.sql.sqltypes.AutoString(length=16), nullable=False),
        sa.Column("shape_id", sqlmodel.sql.sqltypes.AutoString(), nullable=True),
        sa.Column("client_ms", sa.Float(), nullable=False),
        sa.Column("monotonic_ms", sa.Float(), nullable=False),
        sa.Column("aligned_ms", sa.Float(), nullable=False),
        sa.Column("received_at", sa.TIMESTAMP(timezone=True), nullable=False),
        sa.Column("data", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.ForeignKeyConstraint(
            ["user_id"], ["users.id"], name=op.f("board_recorder_events_user_id_fkey"), ondelete="CASCADE"
        ),
        sa.ForeignKeyConstraint(
            ["workspace_id"],
            ["workspaces.id"],
            name=op.f("board_recorder_events_workspace_id_fkey"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("board_recorder_events_pkey")),
    )
    op.create_index(
        "board_recorder_events_workspace_time", "board_recorder_events", ["workspace_id", "aligned_ms"], unique=False
    )
    op.create_index(op.f("ix_board_recorder_events_id"), "board_recorder_events", ["id"], unique=False)
    op.create_index(op.f("ix_board_recorder_events_user_id"), "board_recorder_events", ["user_id"], unique=False)
    op.create_index(
        op.f("ix_board_recorder_events_workspace_id"), "board_recorder_events", ["workspace_id"], unique=False
    )


def downgrade() -> None:
    op.drop_index(op.f("ix_board_recorder_events_workspace_id"), table_name="board_recorder_events")
    op.drop_index(op.f("ix_board_recorder_events_user_id"), table_name="board_recorder_events")
    op.drop_index(op.f("ix_board_recorder_events_id"), table_name="board_recorder_events")
    op.drop_index("board_recorder_events_workspace_time", table_name="board_recorder_events")
    op.drop_table("board_recorder_events")
