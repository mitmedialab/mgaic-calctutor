/** What the board recorder's tests run. Imported by its files as types only. */
import { vi } from "vitest";
import type { BoardChange, BoardHandle, BoardRecord } from "$lib/editors/whiteboard/registry.svelte";
import { fakeWorkspace } from "../fake";
import { describe } from "./events";
import { boardRecorder } from "./index";
import { Recorder } from "./recorder";
import type { Batch } from "./send";

const stroke = (points: [number, number][], more: Partial<BoardRecord["props"]> = {}): BoardRecord => ({
  id: "shape:s",
  typeName: "shape",
  type: "draw",
  x: 100,
  y: 50,
  meta: {},
  props: {
    color: "black",
    isComplete: false,
    segments: [{ type: "free", points: points.map(([x, y]) => ({ x, y, z: 0.5 })) }],
    ...more,
  },
});

/** A stroke drawn in three moves, finished, recolored, redrawn; a note made by the tutor; a point; a delete. */
export const describedSession = () => {
  const changes: BoardChange[] = [
    { kind: "create", record: stroke([[0, 0]]), by: "person", at: 1 },
    { kind: "update", before: stroke([[0, 0]]), after: stroke([[0, 0], [1.234, 2.345]]), by: "person", at: 2 },
    {
      kind: "update",
      before: stroke([[0, 0], [1.234, 2.345]]),
      after: stroke([[0, 0], [1.234, 2.345], [3, 4]], { isComplete: true }),
      by: "person",
      at: 3,
    },
    { kind: "update", before: stroke([[0, 0]]), after: stroke([[0, 0]], { color: "red" }), by: "tutor", at: 4 },
    { kind: "update", before: stroke([[0, 0], [1, 1]]), after: stroke([[5, 5]]), by: "person", at: 5 },
    { kind: "pointer", x: 10.5, y: -3, buttons: 0, at: 6 },
    { kind: "delete", record: stroke([[0, 0]]), by: "person", at: 7 },
  ];
  return changes.map((change) =>
    describe(change).map(({ kind, by, id, data }) =>
      kind === "create" ? { kind, by, id, type: data.type } : { kind, by, id: id ?? null, data },
    ),
  );
};

const pointer = (at: number): BoardChange => ({ kind: "pointer", x: at, y: at, buttons: 1, at });

/** A recorder on a fake clock, with a server that fails once. */
export const batching = async () => {
  vi.useFakeTimers();
  try {
    const batches: { events: number[]; sent: number; keepalive: boolean }[] = [];
    let failNext = false;
    const status = { recorded: 0, kept: 0, failing: false };
    const recorder = new Recorder({
      workspaceId: "W-1",
      client: "tab-1",
      origin: 1_000_000,
      now: () => 500,
      most: 3,
      status,
      send: async (_, batch: Batch, { keepalive }) => {
        if (failNext) {
          failNext = false;
          throw new Error("offline");
        }
        batches.push({ events: batch.events.map((event) => event.seq), sent: batch.sent, keepalive });
      },
    });
    for (let at = 10; at <= 50; at += 10) recorder.note("a.board", pointer(at));
    const beforeTwoSeconds = batches.length;
    await vi.advanceTimersByTimeAsync(2_000);
    const afterTwoSeconds = structuredClone(batches);
    failNext = true;
    recorder.note("a.board", pointer(60));
    await vi.advanceTimersByTimeAsync(2_000);
    const whileFailing = { ...status, waiting: recorder.waiting };
    await vi.advanceTimersByTimeAsync(2_000);
    const afterRetry = { ...status, waiting: recorder.waiting };
    recorder.note("a.board", pointer(70));
    await recorder.flush(true);
    recorder.note("b.board", pointer(80));
    await recorder.stop();
    recorder.note("b.board", pointer(90));
    return { beforeTwoSeconds, afterTwoSeconds, whileFailing, afterRetry, batches, afterStop: recorder.waiting };
  } finally {
    vi.useRealTimers();
  }
};

/** A board that can be made to change, as `BoardView` registers one. */
const fakeBoard = (entry: string, path: string) => {
  const listeners = new Set<(change: BoardChange) => void>();
  const handle = {
    entry,
    path,
    listen: (listener: (change: BoardChange) => void) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  } as unknown as BoardHandle;
  return { handle, draw: (at: number) => listeners.forEach((listener) => listener(pointer(at))), listeners };
};

/** The add-on following boards as they open and close, and sending as the page goes. */
export const following = async () => {
  vi.useFakeTimers();
  try {
    const sent: { workspace: string; paths: string[]; keepalive: boolean }[] = [];
    let tell: (open: BoardHandle[]) => void = () => {};
    const page = new EventTarget();
    const left = fakeBoard("E-1", "left.board");
    const right = fakeBoard("E-2", "right.board");
    const addon = boardRecorder({
      origin: 0,
      boards: { watch: (listener) => ((tell = listener), listener([left.handle]), () => (tell = () => {})) },
      page: page as unknown as Window,
      send: async (workspace, batch, { keepalive }) =>
        void sent.push({ workspace, paths: batch.events.map((event) => event.path), keepalive }),
    });
    const { handle } = fakeWorkspace();
    const detach = addon.attach(handle);
    left.draw(1);
    tell([left.handle, right.handle]);
    right.draw(2);
    tell([right.handle]);
    const leftListening = left.listeners.size;
    left.draw(3);
    right.draw(4);
    page.dispatchEvent(new Event("pagehide"));
    await vi.advanceTimersByTimeAsync(0);
    right.draw(5);
    detach();
    await vi.advanceTimersByTimeAsync(0);
    return {
      leftListening,
      rightListeningAfterDetach: right.listeners.size,
      sent,
      status: { recorded: addon.status.recorded, kept: addon.status.kept },
    };
  } finally {
    vi.useRealTimers();
  }
};
