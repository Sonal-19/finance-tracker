import { load } from "./load";

/** android/…/appupdate. Android only. */
export type FtAppUpdateModule = {
  /** Google Play's view of a newer version; null when Play can't answer
   * (not installed from Play, offline). */
  appUpdateInfo(): Promise<{
    available: boolean;
    immediateAllowed: boolean;
    versionCode: number;
  } | null>;
  /** Play's full-screen immediate update (restarts the app). */
  startAppUpdate(): Promise<"ok" | "cancelled" | "failed" | "unavailable">;
};

export const FtAppUpdate = load<FtAppUpdateModule>("FtAppUpdate");
