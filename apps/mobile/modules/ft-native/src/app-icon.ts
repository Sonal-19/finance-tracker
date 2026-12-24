import { load } from "./load";

export type FtAppIconModule = {
  appIcon(): Promise<string | null>;
  setAppIcon(name: string | null): Promise<void>;
};

export const FtAppIcon = load<FtAppIconModule>("FtAppIcon");
