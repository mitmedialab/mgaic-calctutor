/// <reference types="vite/client" />

declare const API_BASE: string;

interface ImportMetaEnv {
  /**
   * Add-ons every workspace in this build gets, by name, comma-separated:
   * `VITE_ADDONS=board-recorder npm run build`. Only the names in
   * `DEPLOYABLE` (`lib/addons/examples/index.ts`). See `ADDONS.md`.
   */
  readonly VITE_ADDONS?: string;
}
