/**
 * Posting a batch to `POST /addons/board-recorder/workspaces/{id}/events`
 * (`backend/routes/addons/board_recorder.py`).
 *
 * WITH `fetch`, NOT THE GENERATED CLIENT, for the batch sent as the page
 * goes (`pagehide`): it must be a `keepalive` request, started at once, so it
 * uses the headers the last send had rather than waiting for a fresh token.
 */
import { authorizedHeaders } from "$lib/api";
import { OpenAPI } from "$lib/client";
import type { RecordedEvent } from "./events";

/** One tab's events, as the route takes them. */
export type Batch = { client: string; sent: number; events: RecordedEvent[] };

/** Sends a batch; throws if it was not kept. */
export type Send = (workspaceId: string, batch: Batch, options: { keepalive: boolean }) => Promise<void>;

let lastHeaders: HeadersInit | undefined;

export const sendToServer: Send = async (workspaceId, batch, { keepalive }) => {
  const headers = keepalive && lastHeaders ? lastHeaders : await authorizedHeaders();
  lastHeaders = headers;
  const response = await fetch(`${OpenAPI.BASE}/addons/board-recorder/workspaces/${workspaceId}/events`, {
    method: "POST",
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify(batch),
    keepalive,
  });
  if (!response.ok) throw new Error(`The recording was not kept: ${response.status}`);
};
