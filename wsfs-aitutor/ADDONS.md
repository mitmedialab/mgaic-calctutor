# Add-ons

An add-on is an experiment that runs beside the workspace without changing
`Workspace.svelte`. It hears what the person does, and it can put a banner
above the workspace, take the assistant's place with a panel of its own, ask
the tutor a question, open files, mark lines, and run code out of sight.

The code is in [`frontend/src/lib/addons/`](frontend/src/lib/addons/), and two
small examples are in [`examples/`](frontend/src/lib/addons/examples/):

- [`logger.ts`](frontend/src/lib/addons/examples/logger.ts) prints every
  event to the console.
- [`nudge.svelte.ts`](frontend/src/lib/addons/examples/nudge.svelte.ts) shows
  a banner after a quiet spell, and asks the tutor for a hint when the banner
  is clicked.

One more is meant for real use, with data of its own on the server:
[the board recorder](#the-board-recorder), in
[`board-recorder/`](frontend/src/lib/addons/board-recorder/).

## Trying the examples

In development (`./dev.sh`, or `npm run dev` in `frontend/`), add
`?addons=` to the workspace's address:

```
/app/?addons=logger,nudge
/app/?addons=board-recorder
```

The names are the keys of `EXAMPLES` in
[`examples/index.ts`](frontend/src/lib/addons/examples/index.ts). In the
development build, the nudge waits 30 seconds instead of its usual two
minutes. The parameter does nothing in a production build.

## Writing one

An add-on is an object. Only `attach` is required:

```ts
import type { WorkspaceAddOn } from "$lib/addons";

export const tally = (): WorkspaceAddOn => ({
  attach: (workspace) => {
    let runs = 0;
    const stop = workspace.on("runEnd", ({ path, ok }) => {
      runs += 1;
      if (!ok && runs >= 3) void workspace.tutor.ask(`Why might ${path} keep failing?`);
    });
    return stop; // undo everything attach did: listeners, timers
  },
});
```

`attach` is called once, when the workspace is ready. The function it returns
is called when the workspace closes. An add-on that throws while attaching,
detaching or listening is reported to the console and left out; the
workspace carries on.

To turn it on, either:

- **during development:** add a line to `EXAMPLES` in
  [`examples/index.ts`](frontend/src/lib/addons/examples/index.ts) and open
  `/app/?addons=tally`; or
- **in a deployment:** add it to `DEPLOYABLE` in
  [`examples/index.ts`](frontend/src/lib/addons/examples/index.ts) and name it
  when the frontend is built: `VITE_ADDONS=tally` (comma-separated for
  several). Every workspace that build opens then has it, a guest's too:
  [`routes/app/+page.svelte`](frontend/src/routes/app/+page.svelte) passes
  them (`addonsFor`), beside the development ones. A build without
  `VITE_ADDONS` has none.

### What it can hear: `workspace.on(event, listener)`

Each call returns a function that stops the listener.

| Event | Said when | With |
|---|---|---|
| `action` | the person does anything: types in a file (`edit`), types to the tutor (`prompt typing`), asks (`asked`), starts a run (`run`), opens, switches or closes a tab (`panel opened`, `panel active`, `panel closed`), or clicks, presses a key or scrolls anywhere in the workspace (`interaction`, at most every two seconds) | `{ kind, what }` |
| `runEnd` | a run in a file's terminal ends | `{ entry, path, ok, because? }` |
| `fileOpen` | a file opens in a tab of its own | `{ entry, path }` |

New kinds of `action` may be added, so ignore any kind you do not know.

### What it can do: the `WorkspaceHandle`

| | |
|---|---|
| `workspaceId` | the workspace's id, as its routes name it: for an add-on with [data of its own](#data-of-its-own-a-backend-router) |
| `readFileOnScreen()` | the first file on screen and its current text: `{ entry, path, text }`, or `undefined` |
| `tutor.ask(prompt, context?)` | ask the tutor as if the person had asked, with every file on screen, as their own question carries them; `context` goes to the tutor but is not shown in the chat |
| `open(path)` | open a file, or bring its tab forward |
| `highlight(path, from, to, ms)` | open a file and mark lines `from` to `to` for `ms` milliseconds; resolves to a function that clears the mark early |
| `run(path, inputs, ms?)` | run a file as it is on screen, without showing the run or recording it; `input()` is answered from `inputs` |
| `settle(ms?)` | store anything typed but not yet saved, and wait for the server to answer, for at most `ms` milliseconds |

### What it can show, and change

| Field | |
|---|---|
| `banner?: Snippet` | drawn above the workspace, under its own notices, for as long as the add-on is attached; when there is nothing to say, draw nothing |
| `aside?: Snippet<[AsideHandle]>` | a panel drawn in the assistant's place; the file tree is then fixed (nothing can be created, renamed, deleted, uploaded or downloaded), and only the first add-on that has an aside gets the panel |
| `readonly?: (path) => boolean` | open matching files read-only; this is decided when each file opens |
| `downloadable?: boolean` | `false` stops the workspace being downloaded as a copy; if left out it is `true`, unless the add-on has an `aside` |

A snippet can be written in the page that creates the add-on
(`{#snippet banner()}…{/snippet}`). An add-on written in TypeScript can turn
a component into one with `createComponentSnippet(Component, props)`, as the nudge does with
[`NudgeBanner.svelte`](frontend/src/lib/addons/examples/NudgeBanner.svelte).
To change what the banner shows, keep the state in a class with `$state`
fields and pass the class to the component.

## Testing one

[`fake.ts`](frontend/src/lib/addons/fake.ts) gives a handle with no workspace
behind it. You say events to it as the workspace would, then read back what
the add-on asked for (`prompts`, `openedPaths`, `highlights`):

```ts
const { handle, say, prompts } = fakeWorkspace();
const detach = myAddOn().attach(handle);
say("action", { kind: "edit", what: {} });
```

Vitest only collects this repository's two kinds of tests; a plain
`.test.ts` file is not run:

- **Tests written as types**, beside the code, in a `declare namespace`.
  The functions they call go in a `*.harness.ts` file. See `logger.ts`, and
  `nudge.svelte.ts`, which runs on a fake clock.
- **Component tests written as snippets**, inside the `.svelte` file. See
  `NudgeBanner.svelte`.

Run them with `npx vitest run src/lib/addons` from `frontend/`.

## Data of its own: a backend router

An add-on that needs to keep data on the server gets a router of its own,
under `backend/routes/addons/`. [The board recorder](#the-board-recorder)'s,
[`board_recorder.py`](backend/routes/addons/board_recorder.py), is one to
copy.

1. **A router:** a new file such as `backend/routes/addons/idle_nudge.py`,
   holding a FastAPI `APIRouter` with its own prefix
   (`/addons/idle-nudge`). [`backend/routes/desmos.py`](backend/routes/desmos.py)
   is a small router to copy the layout from. For the signed-in user and a
   database session, use `UserIDDependency` and `DBSessionDependency` from
   [`backend/routes/dependencies.py`](backend/routes/dependencies.py), as
   [`backend/routes/user.py`](backend/routes/user.py) does.
2. **Including it:** add one `app.include_router(...)` line in
   [`backend/main.py`](backend/main.py), beside `desmos.router` and the
   others.
3. **A table, if it needs one:** add a model under
   [`backend/database/models/`](backend/database/models/), import it in
   `all.py`, and generate a migration with `backend/cli/generate-migration.sh`.
4. **Calling it from the add-on:** run `npm run api` in `frontend/` to
   regenerate the typed client in `src/lib/client`, then call the new
   operation from `attach` or from the add-on's own component.

An add-on that records what people do is collecting their data. Ask before
recording, keep only what the experiment needs, and keep it on your own
server. Never commit that data to a repository.

## The board recorder

A `.board` file is stored and versioned like any other file, but its
versions are coarse: one per save, from whoever saved. Research on how
people tutor at a whiteboard needs every change as it happened, and whose
hand it was: each pen stroke point by point, each shape made, moved,
restyled or deleted, where each person pointed, and which changes the AI
tutor's tools made. The board recorder keeps that.

**How it works.** Every tab records only what it did itself, through
`BoardHandle.listen`
([`changes.ts`](frontend/src/lib/editors/whiteboard/changes.ts)): the
person's strokes, shapes and pointer, and the changes the tutor's tools made
in that tab. Other people's changes arrive through the room and are recorded
by their own tabs. So in a session where a tutor signed in and a student came
in by a guest link share one board, each browser records its own hand. Each
batch goes to `POST /addons/board-recorder/workspaces/{workspace_id}/events`
([`board_recorder.py`](backend/routes/addons/board_recorder.py)) every two
seconds, and as the page goes (a `keepalive` request). The server stamps each
event with the signed-in person who posted it: whose hand it was is the
server's word, not the browser's. A batch that fails is kept and sent again.
The add-on follows every board as it opens and closes (`boards.watch` in
[`registry.svelte.ts`](frontend/src/lib/editors/whiteboard/registry.svelte.ts)).

**The events** ([`events.ts`](frontend/src/lib/addons/board-recorder/events.ts)):

| `kind` | When | `data` |
| --- | --- | --- |
| `create` | a shape is made | the whole tldraw record, as the board's text holds it |
| `points` | a pen or highlighter stroke grows | `{ appended: [{ seg, from, points: [[x, y, pressure], …] }] }`: only the points added since the last event, from index `from` of segment `seg`, relative to the shape's `x` and `y` |
| `update` | a shape changes any other way | `{ changed: { "x": 12, "props.color": "red", … } }`: each changed field, with its new value (`null` for one removed) |
| `delete` | a shape is taken off | `{ type }` |
| `pointer` | the pointer moves over the board, at most 20 times a second | `{ x, y, buttons }`, in the board's (page) coordinates |

tldraw grows a stroke by rewriting the whole shape with one more point on
every pointer move. Recording whole records would be quadratic in a stroke's
length, so a stroke is its `create` and then its `points`.

`by` is `tutor` for a change one of the tutor's tools made (a shape the
tutor added, or a change it made while it was acting on the board), and
`person` otherwise. A tutor's change offered on a card is recorded when the
person applies it, as the tutor's.

**Times.** Each event has `t`, the recording tab's wall clock in ms, and
`mono`, its `performance.now()` (steady, for the time between two events of
one tab). The server also keeps `at`: `t` moved onto the server's clock by
how far the tab's clock was off when it sent the batch. Events from the
tutor's machine and the student's then fall on one timeline, which can be
lined up with a recording of the call by wall-clock time.

**The export.** `GET /addons/board-recorder/workspaces/{workspace_id}/events.jsonl`
gives every event kept for a workspace, one JSON object a line, in the
order of `at`. Only the workspace's owner, the course's staff and platform
admins may export; a guest may not, even from the workspace they were
invited to. In development, with the app at `localhost:5173`, the address is
`http://localhost:5173/backend/addons/board-recorder/workspaces/<id>/events.jsonl`,
with the `Authorization` header the app sends. One line:

```json
{"user":"7Hq3…","email":"tutor@example.edu","role":"owner","client":"0b6c…","seq":41,"at":1782901234567.3,"t":1782901234102,"mono":81234.5,"path":"limits.board","kind":"points","by":"person","id":"shape:x1y2","data":{"appended":[{"seg":0,"from":12,"points":[[30.5,4.25,0.5],[31.75,5.0,0.5]]}]}}
```

`role` is `owner` (the workspace's owner), `guest` (somebody a guest link let
in), `staff` (the course's assistants and instructors) or `student`.

**Turning it on.** In development, `?addons=board-recorder`. In a deployment,
build the frontend with `VITE_ADDONS=board-recorder`: every workspace that
build opens then records its boards, a guest's included. The table it keeps
events in is made by the `board_recorder_events` migration.

**Consent.** Recording what people do is collecting their data. The add-on
shows a banner for as long as it records ("This whiteboard is being recorded
for research…", with how many events were saved), and nothing else stands in
for asking: get each person's consent before they join a recorded session,
as your study's review requires. Keep the export on your own systems, and
never commit it to a repository.

**Not recorded.** Other kinds of record than shapes (arrows' bindings,
pictures' assets, the camera), and what the room settles after a conflict. A
change this tab made and the board then refused (`text-records.ts`) is
recorded as made. The recording is of the board alone: the call beside it is
Zoom's.

Tests: `events.ts` (what each change becomes), `recorder.ts` (batches, a
failed send, `keepalive`, stopping), `index.ts` (following boards as they
open and close) in `frontend/src/lib/addons/board-recorder/`, `addonNamesFor`
in `examples/index.ts`, and
[`backend/routes/__tests__/board_recorder.py`](backend/routes/__tests__/board_recorder.py)
(who may post and export, attribution, one timeline across two clocks).
