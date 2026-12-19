# A collaborative whiteboard for remote human tutoring

**Release:** `mgaic-data-collection-release` of
[mitmedialab/mgaic-calctutor](https://github.com/mitmedialab/mgaic-calctutor)
(the project's overview is on [`main`](https://github.com/mitmedialab/mgaic-calctutor)).
**License:** MIT.

This is the platform for collecting data on one-on-one calculus tutoring. A
human tutor and a student work together on a real-time shared whiteboard
while they talk over a live Zoom call, and every pen stroke is recorded as it
happens: time-stamped, point by point, and attributed to the person (or the
AI tutor) who made it. It is built on
[wsfs-aitutor](https://github.com/mitmedialab/wsfs-aitutor), vendored here in
[`wsfs-aitutor/`](wsfs-aitutor/). It uses the same whiteboard as the embedded
AI tutor
([`mgaic-tutor-release`](https://github.com/mitmedialab/mgaic-calctutor/tree/mgaic-tutor-release)),
so human sessions recorded here are a like-for-like baseline for the AI tutor.

## How the 2026 sessions ran

Over the summer of 2026 we ran 135 remote, one-on-one calculus tutoring
sessions this way:

1. **The tutor signed in** and opened a whiteboard workspace.
2. **The tutor sent the student a guest link.** The student needed no
   account: the link let them into that one workspace.
3. **They talked over Zoom** and **worked on the shared board**: both
   could write, draw, type math, graph with Desmos and point, and each saw
   the other's strokes and cursor live.
4. **The board's history was recorded** with time stamps and attribution,
   alongside the audio, which was later transcribed. Together these make the
   anonymized dataset (about 170,000 pen strokes, with speech transcripts and
   board contents). It covers limits and derivatives through integration,
   differential equations, series and multivariable topics.

Those sessions ran on an earlier version of the platform with the same
pieces: a [tldraw](https://tldraw.dev) whiteboard kept in a shared Yjs
document (served by Liveblocks), Zoom audio, and guest links. That version
stored the board's history its own way. This release does the same job on
the current platform. The shared board, guest links and Zoom call are part
of wsfs-aitutor, and the stroke-level, attributed history is a new add-on,
the **board recorder**, described below.

**The dataset is not in this repository.** Its release, with analysis
scripts, is planned alongside our submission to the NeurIPS 2027
Evaluations & Datasets track. Every person, picture and recording here is
made up (`*@example.edu`).

## The pieces

| Piece | What it does | Where |
| --- | --- | --- |
| **Shared whiteboard** | A tldraw canvas in a `.board` file, synchronized live through Yjs (self-hosted [Y-Sweet](https://github.com/jamsocket/y-sweet), or Liveblocks). Everyone in the workspace sees each stroke as it is drawn, and each person's cursor in their own color. The file is versioned, and its history can be opened and restored. | [`whiteboard/`](wsfs-aitutor/frontend/src/lib/editors/whiteboard/), [COLLABORATION.md](wsfs-aitutor/COLLABORATION.md) |
| **Math tools on the board** | Typeset math, live Desmos graphs, worked steps checked line by line, number lines. | [`whiteboard/README.md`](wsfs-aitutor/frontend/src/lib/editors/whiteboard/README.md) |
| **Guest links** | The workspace's owner (the tutor) makes a link that lets anybody into that one workspace, with or without an account. Turned on per activity (`guest_links`). Guests get no AI tutor, and their actions are attributed to a guest account of their own. | [FILESYSTEMS.md, "Sharing a person's work"](wsfs-aitutor/FILESYSTEMS.md#sharing-a-persons-work), [`guest_links.py`](wsfs-aitutor/backend/routes/workspace/guest_links.py) |
| **Live audio (and video)** | A call beside the shared workspace through Zoom's Video SDK: everyone in the workspace can join, and mute or unmute themselves. | [`lib/call/`](wsfs-aitutor/frontend/src/lib/call/), [`routes/call.py`](wsfs-aitutor/backend/routes/call.py) |
| **The board recorder** | An add-on that records every change to every board, by whom, as it happens, and exports it as JSON Lines. | [ADDONS.md, "The board recorder"](wsfs-aitutor/ADDONS.md#the-board-recorder) |

## The board recorder

A `.board` file's versions are coarse: one per save, from whoever saved.
Research on how people tutor at a whiteboard needs every change as it
happened, and whose hand made it. The board recorder captures that.

- **Every stroke, point by point.** A pen stroke is its `create` event,
  then `points` events that carry only the points added since the last one,
  each with its pressure. Shapes made, moved, restyled or deleted are
  `create`, `update` and `delete`. Where each person points is `pointer`
  (up to 20 samples a second).
- **Attributed by the server.** Each browser records only what it did
  itself, and the server stamps every batch with the signed-in person who
  sent it: the tutor (`owner` or `staff`) or the student (`guest`). Changes
  the AI tutor's tools make are marked `by: "tutor"`.
- **One timeline.** Each event has the recording tab's wall-clock time
  (`t`), a steady clock (`mono`), and `at`: `t` corrected onto the server's
  clock. The tutor's and the student's events line up with each other, and
  with the call's audio by wall-clock time.
- **Disclosed.** While it records, a banner says so. Get each person's
  consent before they join a recorded session, as your study's review
  requires.

One line of the export:

```json
{"user":"7Hq3…","email":"tutor@example.edu","role":"owner","client":"0b6c…","seq":41,"at":1782901234567.3,"t":1782901234102,"mono":81234.5,"path":"limits.board","kind":"points","by":"person","id":"shape:x1y2","data":{"appended":[{"seg":0,"from":12,"points":[[30.5,4.25,0.5],[31.75,5.0,0.5]]}]}}
```

The full event schema, the export's permissions and what is not recorded are
in [ADDONS.md](wsfs-aitutor/ADDONS.md#the-board-recorder). The recorder is
an add-on, so it changes nothing in the workspace itself. Its code is in
[`addons/board-recorder/`](wsfs-aitutor/frontend/src/lib/addons/board-recorder/)
and [`routes/addons/board_recorder.py`](wsfs-aitutor/backend/routes/addons/board_recorder.py),
with one small, generic addition to the whiteboard: a way for a board to
report the changes made in that browser
([`changes.ts`](wsfs-aitutor/frontend/src/lib/editors/whiteboard/changes.ts)).

## Running a session

You need Docker with Compose v2, Node 24, git, and
[Git LFS](https://git-lfs.com) for the pictures.

**1. Configure.** In `wsfs-aitutor/backend/.env` (never commit it), set:
`ZOOM_VIDEO_SDK_KEY` and `ZOOM_VIDEO_SDK_SECRET` (a Zoom Video SDK app) for
the call, `DESMOS_API_KEY` for graphs, and `COLLABORATION=y-sweet` (or
`liveblocks` and its key) for the shared board.

**2. Start the platform and the course.**

```bash
git clone -b mgaic-data-collection-release https://github.com/mitmedialab/mgaic-calctutor.git
cd mgaic-calctutor/wsfs-aitutor
cp backend/.env.example backend/.env       # then fill it in, as above
(cd frontend && npm ci)
AI_TUTOR_DB_DATA=ai_tutor_db COLLABORATION=y-sweet ./dev.sh
# in a second terminal, from the repository's root: the calculus course,
# with guest links allowed
CALCTUTOR_GUEST_LINKS=1 ./calctutor/seed.sh
```

**3. Run the session.** The tutor signs in (here, `tutor@example.edu` at
<http://localhost:5173/login>) and opens their workspace for an activity
with the recorder on:
<http://localhost:5173/app/?activity=calc-chain-rule&addons=board-recorder>.
**Share → guest link** makes the student's link. Both join the call from
the workspace's call button, and work on the board.

**4. Export.** As the tutor (the workspace's owner) or course staff:

```
GET /backend/addons/board-recorder/workspaces/<workspace id>/events.jsonl
```

**For a deployment**, follow
[`wsfs-aitutor/DEPLOY.md`](wsfs-aitutor/DEPLOY.md) and build the frontend
with the recorder turned on for every workspace, guests' included:
`VITE_ADDONS=board-recorder`. Production requires Y-Sweet or Liveblocks.

## Limits

- The recorder records the board. The call's audio is Zoom's: this release
  does not record or transcribe it, so line the two up by wall-clock time
  (`at`).
- A tab records only its own changes. A person whose tab could not reach
  the server keeps their events and sends them later. Changes made in a
  browser without the add-on (an older build, say) are not recorded.
- The recorder does not capture arrow bindings, image assets or the camera
  (each person's view of the board).
