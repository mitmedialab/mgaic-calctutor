"""Seed CalcTutor: a calculus course, its activities and its tutor, into a
running wsfs-aitutor backend.

Run it with `./calctutor/seed.sh`, which copies this folder into the
backend's container and runs this file there, beside the backend's own code
(the same way `backend/dev.py` seeds the made-up programming course).

It makes, or brings up to date:

- the course "Calculus I with CalcTutor", with the course's tutor
  instructions (`course/TUTOR.md` -> `/course/TUTOR.md`) and its tutor
  settings (`/course/settings.json`: the chat's words, the model, and what
  the tutor may do);
- one activity per folder in `activities/`, each with its problem
  (`PROBLEM.md`, shown above the student's whiteboard), its own tutor notes
  (`TUTOR.md`) and an empty whiteboard (`work.board`) given to each student;
- made-up people to try it with (`*@example.edu`), enrolled in the course.

Everything here is invented. Re-running it rewrites the files above and
changes nothing else.
"""

from __future__ import annotations

import asyncio
import json
import logging
import os
import sys
from pathlib import Path
from typing import Any

sys.path.insert(0, "/app")

from database.models.course import Course  # noqa: E402
from database.models.course_activity import ActivitySlug, CourseActivity  # noqa: E402
from database.models.course_enrollment import CourseEnrollment, CourseRole  # noqa: E402
from database.models.user import User  # noqa: E402
from database.root import db  # noqa: E402
from routes import settings_files  # noqa: E402
from wsfs.main import place  # noqa: E402

_log = logging.getLogger("calctutor.seed")

HERE = Path(__file__).resolve().parent

COURSE_NAME = "Calculus I with CalcTutor"
COURSE_DESCRIPTION = (
    "Single-variable calculus on a shared whiteboard, with an embedded AI tutor "
    "(CalcTutor) that sees the board, checks worked steps, graphs with Desmos and "
    "runs Python."
)

MODEL = os.environ.get("CALCTUTOR_MODEL", "gemini-3.8-flash")
"""Which model answers in this course: one this server offers (see
`backend/.env.example`). Overridden with `CALCTUTOR_MODEL`."""

COURSE_TUTOR: dict[str, Any] = {
    "changes": "offer_or_apply",
    "notes": True,
    "runs_code": True,
    "model": MODEL,
    "chat_title": "Ask CalcTutor",
    "chat_description": (
        "CalcTutor sees your whiteboard: your handwriting, graphs and worked steps."
    ),
    "chat_placeholder": "Ask about your work…",
}

ACTIVITIES = [
    # (folder in activities/, name, slug)
    ("chain-rule", "Derivatives: the chain rule", "calc-chain-rule"),
    ("sketching-derivatives", "Sketching f′ from the graph of f", "calc-sketching-derivatives"),
    ("riemann-sums", "Area under a curve: Riemann sums", "calc-riemann-sums"),
]

PEOPLE: dict[str, CourseRole] = {
    "admin@example.edu": "instructor",
    "tutor@example.edu": "instructor",
    **{f"calc.student{n}@example.edu": "student" for n in range(1, 9)},
}

GUEST_LINKS = os.environ.get("CALCTUTOR_GUEST_LINKS", "") == "1"
"""Let each student's work be shared by a guest link (for remote human
tutoring sessions: see the data-collection release)."""


def read(path: Path) -> str:
    return path.read_text(encoding="utf-8")


async def seed() -> None:
    async with db.session(force_no_expire_on_commit=True) as session:
        course = await Course(name=COURSE_NAME, description=COURSE_DESCRIPTION).get_or_create(
            session, lambda cls: cls.name == COURSE_NAME
        )
        users: dict[str, User] = {}
        for email, role in PEOPLE.items():
            user = await User(email=email, platform_admin=email == "admin@example.edu").get_or_create(
                session, lambda cls, email=email: cls.email == email
            )
            users[email] = user
            await CourseEnrollment(course_id=course.id, user_id=user.id, role=role).get_or_create(
                session,
                lambda cls: cls.course_id == course.id,
                lambda cls, user=user: cls.user_id == user.id,
            )

        activities: list[tuple[str, CourseActivity, str]] = []
        for folder, name, slug in ACTIVITIES:
            activity = await CourseActivity(
                name=name, course_id=course.id, peer_to_peer=True
            ).get_or_create(
                session,
                lambda cls: cls.course_id == course.id,
                lambda cls, name=name: cls.name == name,
            )
            await ActivitySlug(activity_id=activity.id, slug=slug).get_or_create(
                session, lambda cls, slug=slug: cls.slug == slug
            )
            activities.append((folder, activity, slug))

    admin = users["admin@example.edu"]

    # The course's files: how CalcTutor teaches, and its switches.
    course_files = await settings_files.ensure("course", course.id, admin.id)
    await place(
        workspace=course_files,
        files={"TUTOR.md": read(HERE / "course" / "TUTOR.md")},
        user=admin.id,
        overwrite=True,
        warm=False,
    )

    def course_settings(settings: dict[str, Any]) -> None:
        settings["tutor"] = {**settings.get("tutor", {}), **COURSE_TUTOR}

    await settings_files.edit("course", course.id, admin.id, course_settings)

    # Each activity's files: its problem, its tutor notes, an empty board.
    for folder, activity, slug in activities:
        source = HERE / "activities" / folder
        files = await settings_files.ensure("activity", activity.id, admin.id)
        await place(
            workspace=files,
            files={
                "PROBLEM.md": read(source / "PROBLEM.md"),
                "TUTOR.md": read(source / "TUTOR.md"),
                "work.board": "",
            },
            user=admin.id,
            overwrite=True,
            warm=False,
        )

        def activity_settings(settings: dict[str, Any]) -> None:
            settings["release"] = "2026-01-01T00:00"
            settings["peer_to_peer"] = True
            settings["guest_links"] = GUEST_LINKS
            settings["starter_files"] = [
                {"path": "/activity/work.board", "metadata": "/activity/PROBLEM.md"}
            ]
            settings["layout"] = "file_and_chat"
            settings["layout_file"] = "/activity/work.board"

        await settings_files.edit("activity", activity.id, admin.id, activity_settings)
        print(f"  activity: {activity.name}  ->  /app/?activity={slug}")

    print(
        json.dumps(
            {"course": COURSE_NAME, "model": MODEL, "people": list(PEOPLE), "guest_links": GUEST_LINKS},
            indent=2,
        )
    )


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    asyncio.run(seed())
