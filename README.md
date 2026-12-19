# mgaic-calctutor

**Empowering Underserved Students: AI-Driven Calculus Tutoring for Equitable Education**

An MIT Generative AI Impact Consortium (MGAIC) 2025 seed-grant project at MIT.
PIs: Cynthia Breazeal and Eric Klopfer.

Many students who want to take calculus have no one to teach it to them. This
project builds toward an AI calculus tutor that works the way a good human
tutor does: on a shared whiteboard, looking at the student's own handwriting,
graphs and worked steps, and responding there, not only in text. It runs on
[wsfs-aitutor](https://github.com/mitmedialab/wsfs-aitutor), an open-source
platform for student workspaces with an embedded AI tutor. This repository
shows how to use that platform for calculus tutoring.

![CalcTutor marks a wrong step, leaves a hint beside it, and graphs the student's tangent line against the true one](media/overview/calctutor.png)

## Two releases, one platform

This project has two software releases. Each is a branch of this repository,
and each branch's README explains how to run that release:

| Release | What it is | Branch |
| --- | --- | --- |
| **Embedded AI calculus tutor (CalcTutor)** | A browser-based workspace where a student works on a `.board` whiteboard, and an AI tutor that sees the board, checks worked steps line by line, and acts on the board with Desmos graphs, Python checks and hints placed beside the work. | [`mgaic-tutor-release`](https://github.com/mitmedialab/mgaic-calctutor/tree/mgaic-tutor-release) |
| **Collaborative whiteboard for remote human tutoring** | The data-collection platform: a real-time shared whiteboard with live Zoom audio, where a human tutor and a student (invited by a guest link) work together, and every pen stroke is recorded, time-stamped and attributed to whoever made it. | [`mgaic-data-collection-release`](https://github.com/mitmedialab/mgaic-calctutor/tree/mgaic-data-collection-release) |

Both use the same whiteboard. The human tutoring sessions ran on the same
board the AI tutor is embedded in, so the recorded sessions are both
examples of expert tutoring and a like-for-like baseline for evaluating
CalcTutor.

## What we did, and why

**Year 1 began with a prototype, and the prototype showed a gap.** In 2025,
multimodal language models were strong at answering written questions,
explaining concepts and making one-off graphs (in Desmos or Python). They
were unreliable at the visual side of tutoring: they often misread
hand-drawn graphs, and they did not consistently understand a student's
mark-up of a graph.

**So we collected data in the tutor's target setting.** Over the summer of
2026 we ran **135 remote, one-on-one calculus tutoring sessions** with human
tutors on our collaborative whiteboard, with audio over Zoom. The result is
an anonymized multimodal dataset: time-stamped pen strokes (about 170,000),
speech transcripts, and board contents. It covers limits and derivatives
through integration, differential equations, series and multivariable
topics. The dataset also gives material for training sketch-generation
models, so that an AI tutor's drawings can look more like a human tutor's.
How the platform was set up for the sessions is in
[`mgaic-data-collection-release`](https://github.com/mitmedialab/mgaic-calctutor/tree/mgaic-data-collection-release).

**Then the models caught up.** Late in 2026 we went back to the original
plan of an LLM-powered multimodal tutor. Preliminary testing indicates that
current models' visual understanding is now good enough to tutor students
who work in chat or speech, and on a whiteboard with math tools. In our
current prototype, CalcTutor:

- receives both a **picture** of the student's whiteboard and a
  **structured description** of everything on it;
- sees each **worked step checked automatically**, line by line (✓ ✗), with
  the reason a wrong line is wrong;
- **acts on the whiteboard**: it puts hints beside the student's work, and
  inserts and changes **interactive Desmos graphs**;
- runs **Python** to check its claims and to run small simulations.

The details are in
[`mgaic-tutor-release`](https://github.com/mitmedialab/mgaic-calctutor/tree/mgaic-tutor-release).

**Next** we will benchmark CalcTutor against the human-tutoring data, and
submit the dataset to the NeurIPS 2027 Evaluations & Datasets track.

## Outputs

| Output | Type | License | Where |
| --- | --- | --- | --- |
| Embedded AI calculus tutor (browser-based workspace with AI tutor and `.board` whiteboard) | Software (web platform) | MIT | [`tree/mgaic-tutor-release`](https://github.com/mitmedialab/mgaic-calctutor/tree/mgaic-tutor-release) |
| Collaborative whiteboard for remote human tutoring (real-time shared canvas with live Zoom audio) | Software (data-collection platform) | MIT | [`tree/mgaic-data-collection-release`](https://github.com/mitmedialab/mgaic-calctutor/tree/mgaic-data-collection-release) |
| Multimodal Calculus Tutoring Dataset (anonymized; 135 sessions) and analysis scripts | Dataset | MIT | Release planned alongside the NeurIPS 2027 submission |
| *A Multimodal Dataset of Remote One-on-One Calculus Tutoring on a Shared Digital Whiteboard* (working title) | Paper, in preparation | | Target: NeurIPS 2027 Evaluations & Datasets track |

Paper authors: Cynthia Breazeal, Hendery Chen, Joe Diaz, Jenny Gardony,
Eric Klopfer, Parker Malachowsky, Eugene Park, Antonio Torralba, Claudia
Urrea, Yael Vinker, Daniel Wendel.

**No tutoring data is in this repository**, on any branch. Every person,
screenshot and video here is made up (`*@example.edu`).

## What is in this repository

| Path | What |
| --- | --- |
| [`wsfs-aitutor/`](wsfs-aitutor/) | The platform, vendored with [git-subrepo](https://github.com/ingydotnet/git-subrepo) from [mitmedialab/wsfs-aitutor](https://github.com/mitmedialab/wsfs-aitutor). Its [README](wsfs-aitutor/README.md) covers running it, and [TUTOR.md](wsfs-aitutor/TUTOR.md) covers the tutor. |
| [`calctutor/`](calctutor/) | The calculus course: CalcTutor's teaching instructions, three activities, and a script that seeds them into a running platform. |
| [`scripts/`](scripts/) | The scripts that recorded the screenshots and videos in `media/`. |
| `media/` | Screenshots and videos, stored with Git LFS. |

## Quick start

You need Docker with Compose v2, Node 24, git, and
[Git LFS](https://git-lfs.com) for the pictures. A devcontainer
(`.devcontainer/`) has all of these.

```bash
git clone https://github.com/mitmedialab/mgaic-calctutor.git
cd mgaic-calctutor/wsfs-aitutor
cp backend/.env.example backend/.env    # add a model key: GEMINI_API_KEY, OPENAI_API_KEY, ...
(cd frontend && npm ci)
AI_TUTOR_DB_DATA=ai_tutor_db COLLABORATION=y-sweet ./dev.sh
```

Once the stack is up, seed the calculus course from a second terminal, and
open it as a made-up student:

```bash
./calctutor/seed.sh
# then open http://localhost:5173/login, sign in as calc.student1@example.edu,
# and go to http://localhost:5173/app/?activity=calc-chain-rule
```

Interactive Desmos graphs need a `DESMOS_API_KEY`, and the Zoom call needs
`ZOOM_VIDEO_SDK_KEY` and `ZOOM_VIDEO_SDK_SECRET`, all in
`wsfs-aitutor/backend/.env`. Never commit that file.
[`wsfs-aitutor/DEPLOY.md`](wsfs-aitutor/DEPLOY.md) explains how to run it for
real people.

## Working on the platform

`wsfs-aitutor/` is a git subrepo. Fixes to the platform made here can be sent
back upstream, and upstream changes can be pulled in:

```bash
git subrepo pull wsfs-aitutor   # bring in upstream changes
git subrepo push wsfs-aitutor   # send this repository's platform fixes upstream
```

## License

MIT. See [LICENSE](LICENSE).
