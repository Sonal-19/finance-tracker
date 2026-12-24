import { load } from "./load";

export type FtAppUpdateModule = {
  appUpdateInfo(): Promise<{
    available: boolean;
    immediateAllowed: boolean;
    versionCode: number;
  } | null>;
  startAppUpdate(): Promise<"ok" | "cancelled" | "failed" | "unavailable">;
};

export const FtAppUpdate = load<FtAppUpdateModule>("FtAppUpdate");
