"""What the board recorder add-on keeps: every change made to a whiteboard,
as it happened, and who made it (`routes/addons/board_recorder.py`,
`frontend/src/lib/addons/board-recorder/`).

A `.board` file is stored and versioned like any other file, but its versions
are coarse: one per save, from whoever saved. Research on how people tutor at
a board needs more: each pen stroke as it was drawn, point by point, each
shape moved or deleted, where each person pointed, and whose hand it was. Each
browser in a shared workspace records its own changes and posts them here; the
server says who posted them, so a row's `user_id` is never the browser's word.
"""

from __future__ import annotations

from datetime import datetime
from typing import Any, cast

from sqlalchemy import TIMESTAMP, Index
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.types import TypeEngine
from sqlmodel import Field

from database.models.user import User
from database.models.workspace import Workspace
from database.sqlmodel_utils.associations import ID, ForeignKeyField, WithID
from database.sqlmodel_utils.tablenames import tablename
from utils.time import now

_WHEN = cast(type[TypeEngine[Any]], TIMESTAMP(timezone=True))


class BoardRecorderEvent(WithID, tablename("custom", "board_recorder_events"), table=True):
    __table_args__ = (Index("board_recorder_events_workspace_time", "workspace_id", "aligned_ms"),)

    workspace_id: ID = ForeignKeyField(Workspace, description="The workspace whose board changed.")
    user_id: ID = ForeignKeyField(User, description="Who posted it: the signed-in person, as the server knows them.")
    client: str = Field(nullable=False, max_length=64, description="The tab that recorded it: one id per open page.")
    seq: int = Field(nullable=False, description="Its place in that tab's recording, from 0.")
    path: str = Field(nullable=False, description="The board's path in the workspace.")
    kind: str = Field(nullable=False, max_length=16, description="create, update, delete, points or pointer.")
    by: str = Field(nullable=False, max_length=16, description="person, or tutor when the AI tutor's tool made the change.")
    shape_id: str | None = Field(default=None, nullable=True, description="The tldraw record the event is about.")
    client_ms: float = Field(nullable=False, description="The recording browser's clock (`Date.now()`), in ms.")
    monotonic_ms: float = Field(nullable=False, description="`performance.now()` in that tab: steady, for intervals.")
    aligned_ms: float = Field(
        nullable=False,
        description="`client_ms` moved onto the server's clock by how far the tab's clock was off when it sent the "
        "batch: one timeline for every person in the session.",
    )
    received_at: datetime = Field(default_factory=now, sa_type=_WHEN, nullable=False)
    data: dict[str, Any] = Field(default_factory=dict, sa_type=cast(type[TypeEngine[Any]], JSONB), nullable=False)


TABLES = (BoardRecorderEvent,)
