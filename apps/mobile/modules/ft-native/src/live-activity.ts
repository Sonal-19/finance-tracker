import { load } from "./load";

/** What the Live Activity shows; amounts in paise, like everywhere else. */
export type ActivityState = {
  spentToday: number;
  spentMonth: number;
  budget?: number | null;
  count: number;
  lastTitle?: string | null;
  lastAmount?: number | null;
  lastType?: "credit" | "debit" | null;
};

/** ios/LiveActivity. iPhone only. */
export type FtLiveActivityModule = {
  areActivitiesEnabled(): boolean;
  activeActivityId(): string | null;
  startActivity(title: string, state: ActivityState): Promise<string>;
  updateActivity(state: ActivityState): Promise<boolean>;
  endActivity(): Promise<void>;
};

export const FtLiveActivity = load<FtLiveActivityModule>("FtLiveActivity");
