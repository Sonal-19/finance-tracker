import { load } from "./load";

/** ios/Session. iPhone only. */
export type FtSessionModule = {
  /** Shares the session and API address with the widget and App Intents;
   * a null token signs them out. */
  setSession(token: string | null, apiUrl: string, group: string): void;
};

export const FtSession = load<FtSessionModule>("FtSession");
