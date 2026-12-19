/**
 * The boards open right now, for the tutor.
 *
 * Deliberately free of tldraw at runtime (types only), so the chat can import
 * this without pulling the whiteboard into every page.
 */
import type { Item, AddedShape, Summary, Update } from "./operations";
import type { GraphChange, GraphSpec } from "./desmos";

/**
 * One open board, as the tutor's tools reach it (`tutor/tools.ts`):
 * registered with {@link boards} by `BoardView` while it is shown. Every
 * change is the tutor's, marked `by: "tutor"` unless `add` is told otherwise.
 */
export type BoardHandle = {
  /** The open file's id. */
  entry: string;
  /** The file's path in the workspace. */
  path: string;
  /** The board as the tutor reads it: one short entry per shape. */
  summary: () => Summary;
  /** What the person sees, as a PNG; `undefined` when it cannot be drawn. */
  picture: () => Promise<Blob | undefined>;
  /** Put new things on the board, placed beside what is there unless told where: what was made, and where. */
  add: (items: Item[], by?: "tutor" | "student") => Promise<AddedShape[]>;
  /** Change shapes by id: the ids that were not there. */
  update: (changes: Update[]) => string[];
  /** Take shapes off by id: the ids that were already gone. */
  remove: (ids: string[]) => string[];
  /** Change a Desmos graph on the board: the graph as it now is. */
  editGraph: (id: string, change: GraphChange) => Promise<GraphSpec>;
  /**
   * Hear what THIS TAB does to the board, as it does it: each shape made,
   * changed or taken off, by the person here or by the tutor's tools (which
   * run in the asker's tab), and where the pointer moves over the board.
   * Other people's changes, which arrive through the room, are theirs to
   * report. Until the function this returns is called. See `changes.ts`.
   */
  listen?: (listener: (change: BoardChange) => void) => () => void;
};

/**
 * A tldraw record as {@link BoardChange} carries it: the JSON the board's
 * text holds for it (`text-records.ts`). Typed loosely so this module stays
 * free of tldraw.
 */
export type BoardRecord = {
  id: string;
  typeName: string;
  type?: string;
  x?: number;
  y?: number;
  meta?: Record<string, unknown>;
  props?: Record<string, unknown>;
  [field: string]: unknown;
};

/** Who made a change in this tab: the person here, or the tutor's tool. */
export type ChangedBy = "person" | "tutor";

/**
 * One thing this tab did to a board ({@link BoardHandle.listen}). `at` is
 * `performance.now()` when it happened.
 */
export type BoardChange =
  | { kind: "create"; record: BoardRecord; by: ChangedBy; at: number }
  | { kind: "update"; before: BoardRecord; after: BoardRecord; by: ChangedBy; at: number }
  | { kind: "delete"; record: BoardRecord; by: ChangedBy; at: number }
  /** The pointer over the board, in the board's own (page) coordinates; `buttons` as the DOM gives them. */
  | { kind: "pointer"; x: number; y: number; buttons: number; at: number };

/** The open boards, most recently used first. Use the one instance, {@link boards}. */
class Boards {
  #open = $state<{ handle: BoardHandle; active: number }[]>([]);

  /** Every open board, most recently used first. */
  get all(): BoardHandle[] {
    return [...this.#open].sort((a, b) => b.active - a.active).map(({ handle }) => handle);
  }

  /** The board the person is working on: the one they touched last. */
  get current(): BoardHandle | undefined {
    return this.all[0];
  }

  /** Register a board as open and the most recently used, in place of any earlier handle for its file. */
  register(handle: BoardHandle) {
    this.#open = [...this.#open.filter((o) => o.handle.entry !== handle.entry), { handle, active: Date.now() }];
    this.#tell();
  }

  #watchers = new Set<(open: BoardHandle[]) => void>();

  /**
   * Be told the open boards now, and again each time one opens or closes
   * (not when one is merely used): for an add-on that follows every board,
   * such as the board recorder. Until the function this returns is called.
   */
  watch(listener: (open: BoardHandle[]) => void): () => void {
    this.#watchers.add(listener);
    listener(this.all);
    return () => void this.#watchers.delete(listener);
  }

  #tell() {
    const open = this.all;
    for (const listener of [...this.#watchers]) listener(open);
  }

  /** Mark a board as the one the person is working on now. */
  markActive(entry: string) {
    const slot = this.#open.find((o) => o.handle.entry === entry);
    if (slot) slot.active = Date.now();
  }

  /** Forget a board, whichever handle registered it. */
  unregister(entry: string) {
    if (!this.#open.some((o) => o.handle.entry === entry)) return;
    this.#open = this.#open.filter((o) => o.handle.entry !== entry);
    this.#tell();
  }
}

/** The boards open in this tab, for the tutor. See {@link Boards}. */
export const boards = new Boards();
