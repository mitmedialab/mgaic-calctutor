/**
 * What the board recorder's banner shows: how much has been recorded and
 * kept, and whether keeping it is failing. Fields with `$state`, so the
 * banner redraws as they change (`ADDONS.md`, "What it can show").
 */
export class RecorderStatus {
  /** Events recorded in this tab since the workspace opened. */
  recorded = $state(0);
  /** Of those, how many the server has kept. */
  kept = $state(0);
  /** Whether the last attempt to send failed; it is tried again. */
  failing = $state(false);
}
