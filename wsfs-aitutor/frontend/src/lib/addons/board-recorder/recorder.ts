/**
 * THE RECORDING, for one workspace in one tab: each change turned into
 * events (`events.ts`), numbered and timed, and sent in batches.
 *
 * - A batch goes every `every` ms while there is something to send, and at
 *   most `most` events at a time; the rest go next.
 * - A batch that fails is kept, and sent again first: nothing is lost to a
 *   dropped connection. More than `keep` waiting, and the oldest pointer
 *   samples are let go before any change to the board.
 * - `flush(true)`, as the page goes, sends what is waiting as a `keepalive`
 *   request, which the browser finishes after the page has gone.
 *
 * TIMES: `mono` is `performance.now()` when the change happened; `t` is the
 * same moment on the wall clock (`timeOrigin + mono`), and `sent` is the
 * wall clock when the batch left, by the same reckoning. The server moves
 * `t` onto its own clock by how far `sent` was from its own time, so two
 * people's events, from two machines, fall on one timeline.
 */
import type { BoardChange } from "$lib/editors/whiteboard/registry.svelte";
import { describe, type RecordedEvent } from "./events";
import type { Batch, Send } from "./send";
import type { RecorderStatus } from "./status.svelte";

export type RecorderOptions = {
  workspaceId: string;
  send: Send;
  /** Where the counts the banner shows go. */
  status?: Pick<RecorderStatus, "recorded" | "kept" | "failing">;
  /** How often a batch goes, in ms. */
  every?: number;
  /** The most events in one batch. */
  most?: number;
  /** The most events kept waiting while sending fails. */
  keep?: number;
  /** This tab's id; a fresh one unless given. */
  client?: string;
  /** `performance.timeOrigin`, unless given (tests give a fixed one). */
  origin?: number;
  /** `performance.now()`, unless given. */
  now?: () => number;
};

export class Recorder {
  readonly client: string;
  #options: Required<Omit<RecorderOptions, "status" | "client">> & Pick<RecorderOptions, "status">;
  #waiting: RecordedEvent[] = [];
  #seq = 0;
  #timer: ReturnType<typeof setTimeout> | undefined;
  #sending: Promise<void> | undefined;
  #stopped = false;
  /** Events let go because too many were waiting. */
  dropped = 0;

  constructor(options: RecorderOptions) {
    this.client = options.client ?? crypto.randomUUID();
    this.#options = {
      every: 2_000,
      most: 500,
      keep: 50_000,
      origin: performance.timeOrigin,
      now: () => performance.now(),
      ...options,
    };
  }

  /** Record one change to the board at `path`. */
  note(path: string, change: BoardChange) {
    if (this.#stopped) return;
    const mono = Math.round(change.at * 10) / 10;
    const t = Math.round(this.#options.origin + change.at);
    for (const described of describe(change)) {
      this.#waiting.push({ seq: this.#seq++, t, mono, path, ...described });
      if (this.#options.status) this.#options.status.recorded += 1;
    }
    this.#trim();
    this.#schedule();
  }

  /** Send what is waiting now; with `keepalive`, as a request that outlives the page. */
  flush(keepalive = false): Promise<void> {
    if (keepalive) {
      const events = this.#waiting.splice(0, this.#options.most);
      if (events.length === 0) return Promise.resolve();
      return this.#post(events, true).catch(() => void this.#waiting.unshift(...events));
    }
    this.#sending ??= this.#sendAll().finally(() => (this.#sending = undefined));
    return this.#sending;
  }

  /** Send what is left and record nothing more. */
  async stop() {
    this.#stopped = true;
    clearTimeout(this.#timer);
    this.#timer = undefined;
    await this.flush();
  }

  /** How many events are waiting to be sent. */
  get waiting() {
    return this.#waiting.length;
  }

  async #sendAll() {
    while (this.#waiting.length > 0) {
      const events = this.#waiting.splice(0, this.#options.most);
      try {
        await this.#post(events, false);
      } catch {
        this.#waiting.unshift(...events);
        this.#schedule();
        return;
      }
    }
  }

  async #post(events: RecordedEvent[], keepalive: boolean) {
    const batch: Batch = { client: this.client, sent: Math.round(this.#options.origin + this.#options.now()), events };
    const status = this.#options.status;
    try {
      await this.#options.send(this.#options.workspaceId, batch, { keepalive });
    } catch (reason) {
      if (status) status.failing = true;
      throw reason;
    }
    if (status) {
      status.kept += events.length;
      status.failing = false;
    }
  }

  #schedule() {
    if (this.#timer !== undefined || this.#waiting.length === 0) return;
    this.#timer = setTimeout(() => {
      this.#timer = undefined;
      void this.flush();
    }, this.#options.every);
  }

  #trim() {
    let over = this.#waiting.length - this.#options.keep;
    if (over <= 0) return;
    // Pointer samples first: where somebody pointed matters less than what they drew.
    const kept: RecordedEvent[] = [];
    for (const event of this.#waiting) {
      if (over > 0 && event.kind === "pointer") {
        over -= 1;
        this.dropped += 1;
      } else kept.push(event);
    }
    this.#waiting = kept;
    while (this.#waiting.length > this.#options.keep) {
      this.#waiting.shift();
      this.dropped += 1;
    }
  }
}

import type { Expect, Invoke } from "../../../../suede.nests/dsl.import.meta.vitest.ts";
import type { batching } from "./board-recorder.harness";

declare namespace Recorder {
  /**
   * Nothing goes before two seconds; then everything waiting, `most` at a
   * time, numbered in order. A batch that fails is kept and sent first next
   * time. As the page goes, what waits is sent as a keepalive request;
   * stopping sends the rest, and nothing is recorded after.
   */
  export type Batches = Expect<
    Invoke<typeof batching, []>,
    "=",
    {
      beforeTwoSeconds: 0;
      afterTwoSeconds: [
        { events: [0, 1, 2]; sent: 1_000_500; keepalive: false },
        { events: [3, 4]; sent: 1_000_500; keepalive: false },
      ];
      whileFailing: { recorded: 6; kept: 5; failing: true; waiting: 1 };
      afterRetry: { recorded: 6; kept: 6; failing: false; waiting: 0 };
      batches: [
        { events: [0, 1, 2]; sent: 1_000_500; keepalive: false },
        { events: [3, 4]; sent: 1_000_500; keepalive: false },
        { events: [5]; sent: 1_000_500; keepalive: false },
        { events: [6]; sent: 1_000_500; keepalive: true },
        { events: [7]; sent: 1_000_500; keepalive: false },
      ];
      afterStop: 0;
    }
  >;
}
