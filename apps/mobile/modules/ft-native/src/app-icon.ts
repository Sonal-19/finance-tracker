import { load } from "./load";

/** ios/AppIcon. iPhone only. */
export type FtAppIconModule = {
  /** The alternate icon in use ("AppIcon-<id>"), null for the default. */
  appIcon(): Promise<string | null>;
  /** null goes back to the default icon. */
  setAppIcon(name: string | null): Promise<void>;
};

export const FtAppIcon = load<FtAppIconModule>("FtAppIcon");
