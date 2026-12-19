/**
 * WHAT THIS TAB DOES TO A BOARD, as it does it: `BoardHandle.listen`
 * (`registry.svelte.ts`), for whatever wants every stroke rather than the
 * board's saved versions -- the board recorder add-on
 * (`lib/addons/board-recorder/`).
 *
 * Heard through the store's side effects, as `binding.ts` writes the board's
 * text, and for the same reason: they run AT ONCE, inside the change, where
 * `store.listen` runs a frame later. Only changes whose source is `user` are
 * told: everything this tab's editor did, by the person's hand or by the
 * tutor's tools (which run in the asker's tab). Other people's changes reach
 * this tab through the room, as `remote`, and their own tabs tell them.
 *
 * WHO: a change is the tutor's while one of its tools is running here
 * (`tutorActing`, which `BoardView` keeps), and a shape made with the
 * tutor's mark (`meta.by === "tutor"`, `operations.ts`) is the tutor's
 * whenever it is made: adding can wait on an upload, and a stroke drawn in
 * that wait is the person's.
 *
 * THE POINTER is sampled as it moves over the board, at most every
 * `POINTER_MS`, in the board's (page) coordinates, so where somebody points
 * can be lined up with what they said.
 *
 * Free of tldraw at runtime: the editor is handed in.
 */
import type { Editor, TLRecord } from "tldraw";
import type { BoardChange, BoardRecord, ChangedBy } from "./registry.svelte";

/** The least time between two pointer samples: 20 a second. */
export const POINTER_MS = 50;

const isTutors = (record: TLRecord) => (record as { meta?: { by?: unknown } }).meta?.by === "tutor";

/**
 * `BoardHandle.listen` for one editor. Nothing is registered with the editor
 * until somebody listens, and everything is taken off when the last stops.
 */
export const changesOf = (editor: Editor, tutorActing: () => boolean) => {
  const listeners = new Set<(change: BoardChange) => void>();
  let stops: (() => void)[] = [];

  const tell = (change: BoardChange) => {
    for (const listener of [...listeners]) {
      try {
        listener(change);
      } catch (reason) {
        console.error("A board listener failed:", reason);
      }
    }
  };
  const by = (record?: TLRecord): ChangedBy => (tutorActing() || (record && isTutors(record)) ? "tutor" : "person");
  const plain = (record: TLRecord) => record as unknown as BoardRecord;

  const start = () => {
    const effects = editor.store.sideEffects;
    stops = [
      effects.registerAfterCreateHandler("shape", (record, source) => {
        if (source === "user") tell({ kind: "create", record: plain(record), by: by(record), at: performance.now() });
      }),
      effects.registerAfterChangeHandler("shape", (before, after, source) => {
        if (source === "user")
          tell({ kind: "update", before: plain(before), after: plain(after), by: by(), at: performance.now() });
      }),
      effects.registerAfterDeleteHandler("shape", (record, source) => {
        if (source === "user") tell({ kind: "delete", record: plain(record), by: by(), at: performance.now() });
      }),
    ];
    const container = editor.getContainer();
    let last = -Infinity;
    const moved = (event: PointerEvent) => {
      const at = performance.now();
      if (at - last < POINTER_MS) return;
      last = at;
      const point = editor.screenToPage({ x: event.clientX, y: event.clientY });
      tell({ kind: "pointer", x: Math.round(point.x * 10) / 10, y: Math.round(point.y * 10) / 10, buttons: event.buttons, at });
    };
    container.addEventListener("pointermove", moved, { passive: true });
    stops.push(() => container.removeEventListener("pointermove", moved));
  };

  return (listener: (change: BoardChange) => void) => {
    if (listeners.size === 0) start();
    listeners.add(listener);
    return () => {
      if (!listeners.delete(listener) || listeners.size > 0) return;
      for (const stop of stops) stop();
      stops = [];
    };
  };
};
