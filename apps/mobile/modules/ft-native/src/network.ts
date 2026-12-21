import type { EventSubscription } from "expo";

import { load } from "./load";

/** ios/Network, android/…/network. */
export type FtNetworkModule = {
  /** Connected now (Android: and the connection was validated to reach the internet). */
  isOnline(): boolean;
  addListener(
    event: "change",
    listener: (e: { online: boolean }) => void,
  ): EventSubscription;
};

export const FtNetwork = load<FtNetworkModule>("FtNetwork");
