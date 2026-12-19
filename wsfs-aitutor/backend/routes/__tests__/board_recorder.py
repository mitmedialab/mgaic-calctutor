"""The board recorder's routes (`routes/addons/board_recorder.py`):

- the owner, and a guest who came in by the workspace's link, may post what
  their own tab recorded; somebody outside the workspace may not;
- each event is kept as the signed-in person's, whatever the batch says;
- the export is for the course's staff and the owner, not for a guest or a
  classmate, and gives back every event in time order, with who made it and
  their part in the session.
"""

from __future__ import annotations

import json

from fastapi import status

from conftest import TestClient, TestSession
from database.models.board_recorder import TABLES
from database.sqlmodel_utils.management import create_tables_for_models
from routes.__tests__.filesystems import someone
from routes.__tests__.guest_links import a_guest, a_session, browser, made  # noqa: F401  (`browser` is a fixture)
from utils.base58 import encode_uuid


def batch(client: str, sent: float, *events: dict) -> dict:
    return {"client": client, "sent": sent, "events": list(events)}


def event(seq: int, t: float, kind: str = "points", **more) -> dict:
    return {"seq": seq, "t": t, "mono": t - 1_000, "path": "board.board", "kind": kind, **more}


async def test_the_people_in_a_session_record_their_own_strokes_and_staff_export_them(
    browser: TestClient, test_session: TestSession  # noqa: F811
):
    await create_tables_for_models(test_session, *TABLES)
    setup = await a_session(test_session)
    at = f"/addons/board-recorder/workspaces/{setup.work.id}"
    secret = await made(browser, setup.owners, setup.work)
    guest_id, _, guest = await a_guest(browser, secret)
    outsider, outsiders = await someone(test_session)
    classmate, classmates = await someone(test_session, (setup.course, "student"))
    assistant, assistants = await someone(test_session, (setup.course, "assistant"))

    # The owner (the tutor, here) draws first; the guest (the student) after.
    # Their clocks differ by a minute: each batch says when it was sent.
    owners_post = await browser.post(
        f"{at}/events",
        headers=setup.owners,
        json=batch(
            "tab-owner",
            1_000_000.0,
            event(0, 999_000.0, "create", id="shape:a", data={"type": "draw"}),
            event(1, 999_050.0, id="shape:a", data={"seg": 0, "from": 1, "points": [[1, 2, 0.5]]}),
        ),
    )
    assert owners_post.status_code == status.HTTP_200_OK, owners_post.text
    assert owners_post.json() == {"recorded": 2}
    guests_post = await browser.post(
        f"{at}/events",
        headers=guest,
        json=batch(
            "tab-guest",
            1_060_000.0,
            event(0, 1_059_500.0, "pointer", data={"x": 10, "y": 20}),
            event(1, 1_059_900.0, "create", id="shape:b", by="tutor", data={"type": "note"}),
        ),
    )
    assert guests_post.status_code == status.HTTP_200_OK, guests_post.text

    # Somebody outside the workspace is refused, as every workspace route does.
    refused = await browser.post(f"{at}/events", headers=outsiders, json=batch("tab-x", 0.0, event(0, 0.0)))
    assert refused.status_code == status.HTTP_403_FORBIDDEN

    # A guest, a classmate and an outsider may not export; staff and the owner may.
    assert (await browser.get(f"{at}/events.jsonl", headers=guest)).status_code == status.HTTP_403_FORBIDDEN
    assert (await browser.get(f"{at}/events.jsonl", headers=classmates)).status_code == status.HTTP_403_FORBIDDEN
    assert (await browser.get(f"{at}/events.jsonl", headers=outsiders)).status_code == status.HTTP_403_FORBIDDEN
    assert (await browser.get(f"{at}/events.jsonl", headers=setup.owners)).status_code == status.HTTP_200_OK
    export = await browser.get(f"{at}/events.jsonl", headers=assistants)
    assert export.status_code == status.HTTP_200_OK, export.text
    assert export.headers["content-type"].startswith("application/x-ndjson")
    lines = [json.loads(line) for line in export.text.splitlines()]

    # Every event, on one timeline: the owner's two, then the guest's two, in
    # the order they happened, each with who made it and their part.
    assert [(line["client"], line["seq"]) for line in lines] == [
        ("tab-owner", 0),
        ("tab-owner", 1),
        ("tab-guest", 0),
        ("tab-guest", 1),
    ]
    assert [line["role"] for line in lines] == ["owner", "owner", "guest", "guest"]
    assert {line["user"] for line in lines} == {encode_uuid(setup.owner.id), encode_uuid(guest_id)}
    assert [line["kind"] for line in lines] == ["create", "points", "pointer", "create"]
    assert lines[3]["by"] == "tutor" and lines[0]["by"] == "person"
    assert lines[1]["data"] == {"seg": 0, "from": 1, "points": [[1, 2, 0.5]]}
    assert lines[0]["id"] == "shape:a" and lines[2]["id"] is None
    # Moved onto the server's clock by each tab's own offset: the gaps within
    # a batch are kept, and the two tabs' minute apart is gone.
    assert lines[1]["at"] - lines[0]["at"] == 50.0
    assert lines[3]["at"] - lines[2]["at"] == 400.0
    assert abs((lines[2]["at"] - lines[1]["at"]) - (-500 - (-950))) < 5_000
