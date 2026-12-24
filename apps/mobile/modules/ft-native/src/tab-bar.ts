import { load } from "./load";

export type FtTabBarModule = {
  watch(): Promise<boolean>;
  addListener(
    event: "onChange",
    listener: (e: { minimized: boolean }) => void,
  ): { remove(): void };
};

export const FtTabBar = load<FtTabBarModule>("FtTabBar");
