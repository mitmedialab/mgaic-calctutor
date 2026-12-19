/**
 * THE BOARD RECORDER: every change made to a whiteboard in this workspace,
 * as it is made, kept on the server with who made it -- for research on how
 * people tutor at a board. See `ADDONS.md`, "The board recorder".
 *
 * Each tab records only what it did itself (`BoardHandle.listen`): the
 * person's strokes, shapes and pointer, and the changes the tutor's tools
 * made there. So in a session of a tutor and a student, each one's browser
 * records their own hand, and the server, which knows who posted, says whose
 * it was. It follows every board as it opens and closes (`boards.watch`).
 *
 * It shows a banner for as long as it is attached: recording people is
 * collecting their data, and they should see that it is happening.
 */
import { boards as openBoards, type BoardHandle } from "$lib/editors/whiteboard/registry.svelte";
import { createComponentSnippet, type WorkspaceAddOn } from "../index";
import RecorderBanner from "./RecorderBanner.svelte";
import { Recorder, type RecorderOptions } from "./recorder";
import { sendToServer } from "./send";
import { RecorderStatus } from "./status.svelte";

export type BoardRecorderOptions = Partial<Omit<RecorderOptions, "workspaceId" | "status">> & {
  /** The open boards, to follow; the app's own registry unless given. */
  boards?: { watch: (listener: (open: BoardHandle[]) => void) => () => void };
  /** Hear `pagehide` on this; `window` unless given (none outside a browser). */
  page?: Pick<Window, "addEventListener" | "removeEventListener">;
};

export const boardRecorder = (options: BoardRecorderOptions = {}): WorkspaceAddOn & { status: RecorderStatus } => {
  const status = new RecorderStatus();
  return {
    status,
    banner: createComponentSnippet(RecorderBanner, { status }),
    attach: (workspace) => {
      const recorder = new Recorder({ send: sendToServer, ...options, workspaceId: workspace.workspaceId, status });
      const following = new Map<string, () => void>();
      const stopWatching = (options.boards ?? openBoards).watch((open) => {
        for (const handle of open) {
          if (following.has(handle.entry) || !handle.listen) continue;
          following.set(
            handle.entry,
            handle.listen((change) => recorder.note(handle.path, change)),
          );
        }
        for (const [entry, stop] of following) {
          if (open.some((handle) => handle.entry === entry)) continue;
          stop();
          following.delete(entry);
        }
      });
      const page = options.page ?? (typeof window === "undefined" ? undefined : window);
      const leaving = () => void recorder.flush(true);
      page?.addEventListener("pagehide", leaving);
      return () => {
        stopWatching();
        for (const stop of following.values()) stop();
        following.clear();
        page?.removeEventListener("pagehide", leaving);
        void recorder.stop();
      };
    },
  };
};

import type { Expect, Invoke } from "../../../../suede.nests/dsl.import.meta.vitest.ts";
import type { following } from "./board-recorder.harness";

declare namespace boardRecorder {
  /**
   * It listens to each board while it is open and stops when it closes;
   * what it heard goes to this workspace, as the page goes (keepalive) and
   * when it is detached; nothing is heard after.
   */
  export type Following = Expect<
    Invoke<typeof following, []>,
    "=",
    {
      leftListening: 0;
      rightListeningAfterDetach: 0;
      sent: [
        { workspace: "W-1"; paths: ["left.board", "right.board", "right.board"]; keepalive: true },
        { workspace: "W-1"; paths: ["right.board"]; keepalive: false },
      ];
      status: { recorded: 4; kept: 4 };
    }
  >;
}
