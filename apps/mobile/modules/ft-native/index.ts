import { Platform } from "react-native";
import { requireOptionalNativeModule } from "expo";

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

type FtNativeModule = {
  setSession(token: string | null, apiUrl: string, group: string): void;
  areActivitiesEnabled(): boolean;
  activeActivityId(): string | null;
  startActivity(title: string, state: ActivityState): Promise<string>;
  updateActivity(state: ActivityState): Promise<boolean>;
  endActivity(): Promise<void>;
  appIcon(): Promise<string | null>;
  setAppIcon(name: string | null): Promise<void>;
};

/** null on Android and in builds made before the module existed. */
export const FtNative =
  Platform.OS === "ios"
    ? requireOptionalNativeModule<FtNativeModule>("FtNative")
    : null;
