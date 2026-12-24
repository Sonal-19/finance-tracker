import type { EventSubscription } from "expo";

import { load } from "./load";

export type FtNetworkModule = {
  isOnline(): boolean;
  addListener(
    event: "change",
    listener: (e: { online: boolean }) => void,
  ): EventSubscription;
};

export const FtNetwork = load<FtNetworkModule>("FtNetwork");
