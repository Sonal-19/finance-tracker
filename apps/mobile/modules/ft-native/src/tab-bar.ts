import { load } from "./load";

/** ios/TabBar: the iOS 26+ tab bar minimizing and expanding. */
export type FtTabBarModule = {
  /** Finds the tab bar (again if it was replaced) and watches it; resolves
   * with whether it is minimized now. Changes come as `onChange`. */
  watch(): Promise<boolean>;
  addListener(
    event: "onChange",
    listener: (e: { minimized: boolean }) => void,
  ): { remove(): void };
};

export const FtTabBar = load<FtTabBarModule>("FtTabBar");
