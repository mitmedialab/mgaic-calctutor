<!--
  @component
  The banner of the board recorder: it says plainly that the board is being recorded,
  and how much has been kept, for as long as the recorder is attached.
-->
<script lang="ts">
  import type { RecorderStatus } from "./status.svelte";

  let { status }: { status: RecorderStatus } = $props();
</script>

<div
  class="flex items-center gap-2 border-b px-3 py-1 text-xs"
  data-region="board-recorder"
  role="status"
  aria-live="off"
>
  <span class="size-2 flex-none rounded-full bg-red-600" aria-hidden="true"></span>
  <span>
    This whiteboard is being recorded for research: every stroke, change and pointer movement, and who made it.
  </span>
  <span class="text-muted-foreground ml-auto tabular-nums">
    {#if status.failing}
      Saving the recording failed; trying again ({status.recorded - status.kept} waiting)
    {:else}
      {status.kept.toLocaleString()} of {status.recorded.toLocaleString()} events saved
    {/if}
  </span>
</div>

