"""The board recorder add-on's own routes: keeping what each browser recorded
on a whiteboard, and handing it back to the people who run the study.

- `POST /addons/board-recorder/workspaces/{workspace_id}/events`: a batch of
  one tab's events. Anybody who may open the workspace may post (a guest who
  came in by its link included): each posts only what their own tab did, and
  the server, not the tab, says who they are.
- `GET /addons/board-recorder/workspaces/{workspace_id}/events.jsonl`: every
  event kept for the workspace, one JSON object a line, in time order, with
  who made each and their part in the session. For the course's staff,
  platform admins and the workspace's owner.

The add-on, its event kinds and the consent it asks for are in `ADDONS.md`
("The board recorder"), and the browser's side is
`frontend/src/lib/addons/board-recorder/`.
"""

from __future__ import annotations

import json
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import Response
from pydantic import BaseModel, Field
from sqlmodel import col, select

from database.models.board_recorder import BoardRecorderEvent
from database.models.user import User
from database.models.workspace import Workspace
from database.sqlmodel_utils.associations import ID
from routes import filesystems, roles
from routes.dependencies import DBSessionDependency, UserIDDependency, authorize_workspace_access
from utils.base58 import encode_uuid
from utils.time import now

router = APIRouter(prefix="/addons/board-recorder", tags=["addons"])

MOST_EVENTS = 2_000
"""The most events one batch may carry. The add-on sends every two seconds,
and a fast pen makes about 120 points a second, so this is far above need."""

Kind = Literal["create", "update", "delete", "points", "pointer"]


class BoardEvent(BaseModel):
    """One thing that happened on a board, as the recording tab saw it."""

    seq: int = Field(ge=0, description="Its place in the tab's recording.")
    t: float = Field(description="The tab's clock when it happened (`Date.now()`), ms.")
    mono: float = Field(description="`performance.now()` when it happened, ms.")
    path: str = Field(max_length=1024, description="The board's path in the workspace.")
    kind: Kind
    by: Literal["person", "tutor"] = "person"
    id: str | None = Field(default=None, max_length=128, description="The tldraw record it is about.")
    data: dict[str, Any] = Field(default_factory=dict)


class EventBatch(BaseModel):
    client: str = Field(min_length=1, max_length=64, description="The recording tab's id.")
    sent: float = Field(description="The tab's clock as it sent the batch (`Date.now()`), ms.")
    events: list[BoardEvent] = Field(max_length=MOST_EVENTS)


class Recorded(BaseModel):
    recorded: int


@router.post("/workspaces/{workspace_id}/events", operation_id="addons.board_recorder.record")
async def record_board_events(
    workspace_id: ID,
    batch: EventBatch,
    user_id: Annotated[ID, Depends(authorize_workspace_access)],
    session: DBSessionDependency,
) -> Recorded:
    """Keep a batch of one tab's events, as the signed-in person's.

    Each event's time is also kept moved onto the server's clock
    (`aligned_ms`): by how far the tab's clock was from the server's when the
    batch arrived, less nothing for the trip, which is short beside a stroke.
    So two people's events, from two machines whose clocks differ, fall on one
    timeline."""
    received = now()
    skew = received.timestamp() * 1000 - batch.sent
    for event in batch.events:
        session.add(
            BoardRecorderEvent(
                workspace_id=workspace_id,
                user_id=user_id,
                client=batch.client,
                seq=event.seq,
                path=event.path,
                kind=event.kind,
                by=event.by,
                shape_id=event.id,
                client_ms=event.t,
                monotonic_ms=event.mono,
                aligned_ms=event.t + skew,
                received_at=received,
                data=event.data,
            )
        )
    await session.commit()
    return Recorded(recorded=len(batch.events))


async def _may_export(session, user_id: ID, workspace: Workspace) -> bool:
    if workspace.user_id == user_id or await roles.is_platform_admin(session, user_id):
        return True
    course_id = await filesystems.course_of(session, workspace)
    return course_id is not None and await roles.may_administer_course(session, user_id, course_id)


async def _part(session, person: User, workspace: Workspace, course_id: ID | None) -> str:
    """Who somebody was in the session: owner, guest, staff or student."""
    if person.id == workspace.user_id:
        return "owner"
    if person.guest:
        return "guest"
    if course_id is not None and await roles.may_administer_course(session, person.id, course_id):
        return "staff"
    return "student"


@router.get(
    "/workspaces/{workspace_id}/events.jsonl",
    operation_id="addons.board_recorder.export",
    response_class=Response,
)
async def export_board_events(
    workspace_id: ID,
    user_id: UserIDDependency,
    session: DBSessionDependency,
) -> Response:
    """Every event kept for the workspace, as JSON Lines, in the order they
    happened on the server's clock (then by tab and place, for a tie).

    Not behind the workspace's own gate: the course's staff may export a
    student's session without having joined it."""
    workspace = (await session.exec(select(Workspace).where(Workspace.id == workspace_id))).one_or_none()
    if workspace is None or not await _may_export(session, user_id, workspace):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the course's staff and the workspace's owner may export its recording.",
        )
    rows = (
        await session.exec(
            select(BoardRecorderEvent)
            .where(BoardRecorderEvent.workspace_id == workspace_id)
            .order_by(
                col(BoardRecorderEvent.aligned_ms),
                col(BoardRecorderEvent.client),
                col(BoardRecorderEvent.seq),
            )
        )
    ).all()
    course_id = await filesystems.course_of(session, workspace)
    people: dict[ID, dict[str, str]] = {}
    for person_id in {row.user_id for row in rows}:
        person = (await session.exec(select(User).where(User.id == person_id))).one()
        people[person_id] = {
            "user": encode_uuid(person.id),
            "email": person.email,
            "role": await _part(session, person, workspace, course_id),
        }
    lines = [
        json.dumps(
            {
                **people[row.user_id],
                "client": row.client,
                "seq": row.seq,
                "at": round(row.aligned_ms, 1),
                "t": row.client_ms,
                "mono": row.monotonic_ms,
                "path": row.path,
                "kind": row.kind,
                "by": row.by,
                "id": row.shape_id,
                "data": row.data,
            },
            separators=(",", ":"),
        )
        for row in rows
    ]
    return Response(
        content="".join(line + "\n" for line in lines),
        media_type="application/x-ndjson",
        headers={"Content-Disposition": f'attachment; filename="board-{encode_uuid(workspace_id)}.jsonl"'},
    )
