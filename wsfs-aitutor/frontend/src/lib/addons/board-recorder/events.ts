/**
 * WHAT THE BOARD RECORDER KEEPS of each change (`BoardChange`, from
 * `BoardHandle.listen`): compact events, one JSON object each, as
 * `routes/addons/board_recorder.py` stores them.
 *
 * | kind      | when                                   | data |
 * |-----------|----------------------------------------|------|
 * | `create`  | a shape is made                        | the whole record, as the board's text holds it |
 * | `update`  | a shape changes, other than a stroke growing | `{ changed: { "x": 12, "props.color": "red", ... } }`: each field that changed, with its new value (`null` for one taken away) |
 * | `points`  | a pen or highlighter stroke grows      | `{ appended: [{ seg, from, points: [[x, y, pressure], ...] }] }`: only the new points, from index `from` of segment `seg`; points are relative to the shape's `x`, `y` |
 * | `delete`  | a shape is taken off                   | `{ type }` |
 * | `pointer` | the pointer moves over the board       | `{ x, y, buttons }` in page coordinates |
 *
 * WHY `points`: tldraw grows a stroke by rewriting the whole shape with one
 * more point on every pointer move, so recording records would be quadratic
 * in a stroke's length. A stroke is its `create` and then its `points`, each
 * carrying the points drawn since the last.
 */
import type { BoardChange, BoardRecord, ChangedBy } from "$lib/editors/whiteboard/registry.svelte";

export type EventKind = "create" | "update" | "points" | "delete" | "pointer";

/** One event, as it is posted and stored. */
export type RecordedEvent = {
  /** Its place in this tab's recording, from 0. */
  seq: number;
  /** When, by this tab's wall clock, in ms since 1970. */
  t: number;
  /** When, by `performance.now()`: steady, for the time between two events. */
  mono: number;
  /** The board's path in the workspace. */
  path: string;
  kind: EventKind;
  by: ChangedBy;
  /** The shape it is about; none for `pointer`. */
  id?: string;
  data: Record<string, unknown>;
};

/** What a change says, before it is given its place and times. */
export type Described = Pick<RecordedEvent, "kind" | "by" | "id" | "data">;

/** Shapes drawn freehand, whose strokes grow point by point. */
const STROKES = new Set(["draw", "highlight"]);

type Point = { x: number; y: number; z?: number };
type Segment = { type?: string; points?: Point[] };

const round = (value: number, places: number) => Math.round(value * 10 ** places) / 10 ** places;
const compact = ({ x, y, z }: Point): number[] =>
  z === undefined ? [round(x, 2), round(y, 2)] : [round(x, 2), round(y, 2), round(z, 3)];

const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);

/**
 * The points a stroke gained, segment by segment -- or `undefined` when its
 * segments changed in any other way (points moved or taken away, a segment's
 * kind changed), which is then recorded whole as an `update`.
 */
export const appendedPoints = (before: Segment[], after: Segment[]) => {
  if (after.length < before.length) return undefined;
  const appended: { seg: number; from: number; points: number[][] }[] = [];
  for (let seg = 0; seg < after.length; seg += 1) {
    const was = before[seg]?.points ?? [];
    const now = after[seg]?.points ?? [];
    if (before[seg] && before[seg].type !== after[seg].type) return undefined;
    if (now.length < was.length) return undefined;
    // Only the last point of a segment is checked: earlier ones do not move
    // while a stroke is drawn, and checking each would be quadratic too.
    const last = was.length - 1;
    if (last >= 0 && !same(was[last], now[last])) return undefined;
    if (now.length > was.length) appended.push({ seg, from: was.length, points: now.slice(was.length).map(compact) });
  }
  return appended;
};

/** Each field that differs, by its path (`x`, `props.color`, `meta.by`), with its new value; `null` for one taken away. */
export const changedFields = (before: BoardRecord, after: BoardRecord) => {
  const changed: Record<string, unknown> = {};
  const compare = (was: Record<string, unknown>, now: Record<string, unknown>, prefix: string) => {
    for (const key of new Set([...Object.keys(was), ...Object.keys(now)])) {
      if (!prefix && (key === "props" || key === "meta")) continue;
      if (!same(was[key], now[key])) changed[prefix + key] = now[key] ?? null;
    }
  };
  compare(before, after, "");
  compare(before.props ?? {}, after.props ?? {}, "props.");
  compare(before.meta ?? {}, after.meta ?? {}, "meta.");
  return changed;
};

/** The events one change makes: none, one, or (a stroke that grew and also changed otherwise) two. */
export const describe = (change: BoardChange): Described[] => {
  switch (change.kind) {
    case "pointer":
      return [{ kind: "pointer", by: "person", data: { x: change.x, y: change.y, buttons: change.buttons } }];
    case "create":
      return [{ kind: "create", by: change.by, id: change.record.id, data: { ...change.record } }];
    case "delete":
      return [{ kind: "delete", by: change.by, id: change.record.id, data: { type: change.record.type ?? null } }];
    case "update": {
      const { before, after, by } = change;
      const changed = changedFields(before, after);
      const events: Described[] = [];
      if (STROKES.has(String(after.type)) && "props.segments" in changed) {
        const appended = appendedPoints(
          (before.props?.segments as Segment[]) ?? [],
          (after.props?.segments as Segment[]) ?? [],
        );
        if (appended) {
          delete changed["props.segments"];
          if (appended.length > 0) events.push({ kind: "points", by, id: after.id, data: { appended } });
        }
      }
      if (Object.keys(changed).length > 0) events.unshift({ kind: "update", by, id: after.id, data: { changed } });
      return events;
    }
  }
};

import type { Expect, Invoke } from "../../../../suede.nests/dsl.import.meta.vitest.ts";
import type { describedSession } from "./board-recorder.harness";

declare namespace describe {
  /**
   * A stroke is its `create`, then only the points each move added (rounded,
   * relative to the shape); finishing it is an `update` beside them; a
   * change that is not growth is an `update` of the whole field; the tutor's
   * change says so; a pointer sample and a delete are one event each.
   */
  export type Session = Expect<
    Invoke<typeof describedSession, []>,
    "=",
    [
      [{ kind: "create"; by: "person"; id: "shape:s"; type: "draw" }],
      [{ kind: "points"; by: "person"; id: "shape:s"; data: { appended: [{ seg: 0; from: 1; points: [[1.23, 2.35, 0.5]] }] } }],
      [
        { kind: "update"; by: "person"; id: "shape:s"; data: { changed: { "props.isComplete": true } } },
        { kind: "points"; by: "person"; id: "shape:s"; data: { appended: [{ seg: 0; from: 2; points: [[3, 4, 0.5]] }] } },
      ],
      [{ kind: "update"; by: "tutor"; id: "shape:s"; data: { changed: { "props.color": "red" } } }],
      [
        {
          kind: "update";
          by: "person";
          id: "shape:s";
          data: { changed: { "props.segments": [{ type: "free"; points: [{ x: 5; y: 5; z: 0.5 }] }] } };
        },
      ],
      [{ kind: "pointer"; by: "person"; id: null; data: { x: 10.5; y: -3; buttons: 0 } }],
      [{ kind: "delete"; by: "person"; id: "shape:s"; data: { type: "draw" } }],
    ]
  >;
}
