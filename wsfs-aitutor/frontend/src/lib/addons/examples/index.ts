/**
 * The example add-ons, by the name `?addons=` gives them in development:
 * `/app/?addons=logger,nudge`. A new example is a line here.
 */
import type { WorkspaceAddOn } from "../index";
import { boardRecorder } from "../board-recorder";
import { logger } from "./logger";
import { nudge } from "./nudge.svelte";

/** Each example add-on by its `?addons=` name, as a function that makes a fresh one. */
export const EXAMPLES: Record<string, () => WorkspaceAddOn> = {
  logger: () => logger(),
  /** Thirty seconds rather than the ordinary two minutes, to see it without waiting. */
  nudge: () => nudge({ seconds: 30 }),
  /** Records every change to the boards, and who made it (`ADDONS.md`, "The board recorder"). */
  "board-recorder": () => boardRecorder(),
};

/**
 * The add-ons a deployment may turn on for every workspace, by name, at
 * build time (`VITE_ADDONS`). Development's `?addons=` can name any example;
 * a deployment only these.
 */
export const DEPLOYABLE: readonly string[] = ["board-recorder"];

/**
 * The add-ons this page gets: those the build names (`VITE_ADDONS`, from
 * `DEPLOYABLE`), and in development those `?addons=` names too, each once.
 */
export const addonsFor = (from: { built?: string | null; query?: string | null; dev: boolean }) =>
  addonNamesFor(from).map((name) => EXAMPLES[name]());

/** The names `addonsFor` makes add-ons of, in order. */
export const addonNamesFor = ({ built, query, dev }: { built?: string | null; query?: string | null; dev: boolean }) => {
  const fromBuild = namesIn(built ?? null).known.filter((name) => DEPLOYABLE.includes(name));
  const asked = dev ? namesIn(query ?? null) : { known: [], unknown: [] };
  if (asked.unknown.length > 0)
    console.warn(`?addons=: no example called ${asked.unknown.join(", ")}; there are ${Object.keys(EXAMPLES).join(", ")}`);
  return [...new Set([...fromBuild, ...asked.known])];
};

/** The names in an `?addons=` value: comma-separated, spaces ignored, each once, in order. */
export const namesIn = (value: string | null) => {
  const names = [
    ...new Set(
      (value ?? "")
        .split(",")
        .map((name) => name.trim().toLowerCase())
        .filter(Boolean),
    ),
  ];
  return {
    known: names.filter((name) => Object.hasOwn(EXAMPLES, name)),
    unknown: names.filter((name) => !Object.hasOwn(EXAMPLES, name)),
  };
};

/** The examples an `?addons=` value names, each made afresh. Unknown names are warned of and skipped. */
export const examplesNamed = (value: string | null): WorkspaceAddOn[] => {
  const { known, unknown } = namesIn(value);
  if (unknown.length > 0)
    console.warn(`?addons=: no example called ${unknown.join(", ")}; there are ${Object.keys(EXAMPLES).join(", ")}`);
  return known.map((name) => EXAMPLES[name]());
};

import type { Table } from "../../../../suede.nests/dsl.import.meta.vitest.ts";

declare namespace addonNamesFor {
  /**
   * A build names add-ons for everybody, from `DEPLOYABLE` only; in
   * development `?addons=` adds any example, each once; outside it, the
   * query is ignored.
   */
  export type Chosen = Table<
    typeof addonNamesFor,
    [
      [args: [{ query: "logger"; dev: true }], expected: ["logger"]],
      [args: [{ built: "board-recorder"; query: null; dev: false }], expected: ["board-recorder"]],
      [args: [{ built: "board-recorder,logger"; query: "logger"; dev: false }], expected: ["board-recorder"]],
      [args: [{ built: "board-recorder"; query: "board-recorder,nudge"; dev: true }], expected: ["board-recorder", "nudge"]],
    ]
  >;
}

declare namespace namesIn {
  export type ParsedNames = Table<
    typeof namesIn,
    [
      [args: [value: null], expected: { known: []; unknown: [] }],
      [args: [value: ""], expected: { known: []; unknown: [] }],
      [args: [value: "logger"], expected: { known: ["logger"]; unknown: [] }],
      [args: [value: "logger,nudge"], expected: { known: ["logger", "nudge"]; unknown: [] }],
      [args: [value: " Nudge , logger ,"], expected: { known: ["nudge", "logger"]; unknown: [] }],
      [args: [value: "logger,logger"], expected: { known: ["logger"]; unknown: [] }],
      [args: [value: "logger,confetti"], expected: { known: ["logger"]; unknown: ["confetti"] }],
      [args: [value: "toString,constructor"], expected: { known: []; unknown: ["tostring", "constructor"] }],
    ]
  >;
}
