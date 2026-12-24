import { load } from "./load";

export type FtSessionModule = {
  setSession(token: string | null, apiUrl: string, group: string): void;
};

export const FtSession = load<FtSessionModule>("FtSession");
