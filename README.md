# CalcTutor: an embedded AI calculus tutor

**Release:** `mgaic-tutor-release` of
[mitmedialab/mgaic-calctutor](https://github.com/mitmedialab/mgaic-calctutor)
(the project's overview is on [`main`](https://github.com/mitmedialab/mgaic-calctutor)).
**License:** MIT.

CalcTutor is a calculus tutor that works beside a student on a digital
whiteboard. It sees what the student sees, including their handwriting,
graphs and worked steps, and it responds on the board as well as in chat:
it marks the first wrong step, leaves a hint beside it, and graphs the
student's answer against the right one. It is built on
[wsfs-aitutor](https://github.com/mitmedialab/wsfs-aitutor) (vendored here
in [`wsfs-aitutor/`](wsfs-aitutor/)) and configured for calculus by the
files in [`calctutor/`](calctutor/).

[![CalcTutor finds a student's algebra slip, leaves a hint beside it, then graphs the student's tangent line against the true one](media/calctutor/chain-rule-demo.gif)](media/calctutor/chain-rule-demo.mp4)

*A made-up student asks why their tangent line misses the curve. The board
has already marked the third step ✗. CalcTutor puts a hint beside it, and
when asked, graphs the curve, the student's line and the true tangent.
(Sped up; [full video](media/calctutor/chain-rule-demo.mp4).)*

## What a student sees

Each activity is one whiteboard (`work.board`) with the problem above it,
and CalcTutor beside it.

![An activity: the problem above an empty whiteboard, with CalcTutor's chat beside it](media/calctutor/activity.png)

The whiteboard is a [tldraw](https://tldraw.dev) canvas with calculus tools:
a pen for handwriting, typeset math, live **Desmos graphs**, **worked steps**
and **number lines**. Every worked step is checked against the line before
it as the student types, and marked ✓ ✗ ⚠ or ?, with a reason when it is
wrong:

![Worked steps: the third line is marked wrong, "not equal: at x = 1 the line before is 24, this is 12"](media/calctutor/chain-rule-0-work.png)

## What CalcTutor does

The report describes CalcTutor's abilities. Each one maps to a part of the
platform:

| CalcTutor… | How | Where in the platform |
| --- | --- | --- |
| sees an **image** of the student's whiteboard | The picture of the board, as the student had it when they asked, goes with every question that has handwriting on it, and is available to read at any time. | `read_board` with `picture: true`; [TUTOR.md, "What a question carries"](wsfs-aitutor/TUTOR.md#what-a-question-carries) |
| gets a **structured description** of the board | Every typed item (math, steps with their verdicts, graphs with their expressions, notes) as JSON, with ids and positions. | `describe_board`, `read_board` in [`backend/llms/tutor/board.py`](wsfs-aitutor/backend/llms/tutor/board.py) |
| **checks worked steps** line by line | The board's step checker reads a safe LaTeX subset and compares consecutive lines by evaluating them, never with `eval`. The tutor reads each line's verdict and reason. | [`whiteboard/mathcheck.ts`](wsfs-aitutor/frontend/src/lib/editors/whiteboard/mathcheck.ts), [`steps.ts`](wsfs-aitutor/frontend/src/lib/editors/whiteboard/steps.ts) |
| **acts on the whiteboard** | It adds, moves, changes and removes items, placing them `near` the student's work. Each change is a card the student applies, or is made at once when the student turns on "Edits on". | [`whiteboard/operations.ts`](wsfs-aitutor/frontend/src/lib/editors/whiteboard/operations.ts) |
| inserts and changes **interactive Desmos graphs** | A graph on the board, or in the chat, that the student can then explore. | `show_graph`, the board's graph edits; [`whiteboard/desmos.ts`](wsfs-aitutor/frontend/src/lib/editors/whiteboard/desmos.ts) |
| runs **Python** checks and simulations | Python runs in the student's browser (Pyodide), for numbers, tables and figures. | `run_python`; [`backend/llms/tutor/scratch.py`](wsfs-aitutor/backend/llms/tutor/scratch.py) |
| places **hints beside the student's work** | A note placed next to the line it is about, never over it. | `add` with `near`; CalcTutor's instructions |
| remembers the student | It keeps progress notes per student and activity, which the student can read. | `/tutor/progress.md`, `/memory/progress.md`; [FILESYSTEMS.md](wsfs-aitutor/FILESYSTEMS.md) |

After the student's question, CalcTutor read the board, found the first
wrong line, and left a hint next to it:

![CalcTutor's hint note next to the wrong step, and its answer in the chat](media/calctutor/chain-rule-1-hint.png)

When the student asked to see it, CalcTutor put a Desmos graph on the board,
comparing the student's line (red) with the true tangent (green), and moved
its note so that nothing covered the student's work:

![A Desmos graph on the board: the curve, the student's line and the true tangent line](media/calctutor/chain-rule-2-graph.png)

## How it is configured: `calctutor/`

None of this is calculus-specific code. The platform's tutor has no subject
and no teaching style of its own; a course provides both, in files. This
release's course is in [`calctutor/`](calctutor/):

| File | Becomes | What it does |
| --- | --- | --- |
| [`course/TUTOR.md`](calctutor/course/TUTOR.md) | `/course/TUTOR.md` | How CalcTutor teaches: look before speaking, use the step checker's verdicts, hint before solving, and use the board, Desmos and Python. |
| [`activities/*/PROBLEM.md`](calctutor/activities/) | `/activity/PROBLEM.md` | The problem, shown above the student's board. |
| [`activities/*/TUTOR.md`](calctutor/activities/) | `/activity/TUTOR.md` | Notes for the tutor on this activity: common slips, and what is worth graphing. |
| [`seed.py`](calctutor/seed.py) | course and activity settings | The tutor's switches (it may change the board when allowed, keeps notes, runs code), the chat's wording ("Ask CalcTutor"), the model, and each activity's layout: one whiteboard beside the chat. |

The three activities are the chain rule (worked steps and a tangent line),
sketching f′ from the graph of f (handwriting), and Riemann sums (Desmos and
Python). Staff can change any of these files later in the app, like any
other file: the settings take effect as soon as a valid version is saved.

## Running it

You need Docker with Compose v2, Node 24, git, and
[Git LFS](https://git-lfs.com) for the pictures.

```bash
git clone -b mgaic-tutor-release https://github.com/mitmedialab/mgaic-calctutor.git
cd mgaic-calctutor/wsfs-aitutor
cp backend/.env.example backend/.env
#   set a model key: GEMINI_API_KEY (the course uses gemini-3.8-flash by default),
#   or another provider's key and CALCTUTOR_MODEL below;
#   set DESMOS_API_KEY for interactive graphs.
(cd frontend && npm ci)
AI_TUTOR_DB_DATA=ai_tutor_db COLLABORATION=y-sweet ./dev.sh
```

In a second terminal, from the repository's root:

```bash
./calctutor/seed.sh                                 # or CALCTUTOR_MODEL=gpt-5.6-terra ./calctutor/seed.sh
```

Then open <http://localhost:5173/login>, sign in as
`calc.student1@example.edu` (development builds sign in without a
password), and go to:

- <http://localhost:5173/app/?activity=calc-chain-rule>
- <http://localhost:5173/app/?activity=calc-sketching-derivatives>
- <http://localhost:5173/app/?activity=calc-riemann-sums>

Sign in as `admin@example.edu` to see the course's files and settings, and
to preview exactly what CalcTutor is told.

**Deploying** for real students uses the platform's single-host
production setup (the backend, Postgres and Caddy):
[`wsfs-aitutor/DEPLOY.md`](wsfs-aitutor/DEPLOY.md). Then run `seed.sh`
against the production backend's container
(`AI_TUTOR_BACKEND_CONTAINER=wsfs-aitutor-backend`), and use your real
sign-in provider and enrollment in place of the made-up people.
Students can also be launched from an LMS course with LTI 1.3
([`wsfs-aitutor/LTI.md`](wsfs-aitutor/LTI.md)).

## Recording the pictures again

The screenshots and video were recorded by
[`scripts/calctutor-demo.mjs`](scripts/calctutor-demo.mjs) against a seeded
dev stack with a real model, using made-up students:

```bash
(cd wsfs-aitutor/e2e && npm install && npx playwright-core install chromium)
EMAIL=calc.student3@example.edu OUT=/tmp/calctutor-media node scripts/calctutor-demo.mjs chain-rule
```

Answers vary from run to run, because a model writes them.

## Limits

- CalcTutor reads handwriting only from the picture of the board, as the
  model sees it. The step checker checks typed steps; handwritten steps
  are not checked.
- The step checker compares lines by evaluating them. It cannot check a
  line that names a derivative (`f'(x)`), so for those
  steps, write the expressions themselves.
- How well CalcTutor tutors depends on the model that answers. We have not
  yet benchmarked it against the human-tutoring data; that is the next step
  (see [`mgaic-data-collection-release`](https://github.com/mitmedialab/mgaic-calctutor/tree/mgaic-data-collection-release)).
