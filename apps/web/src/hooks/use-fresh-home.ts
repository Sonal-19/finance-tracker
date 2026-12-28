import { spaced } from "$/lib/utils/spaced";
import { useIsRestoring } from "@tanstack/react-query";
import { useEffect } from "react";

import { queryClient } from "@/integrations/tanstack-query/root-provider";
import { useOutbox } from "@/lib/offline/outbox";
import { MONEY_VIEWS, qk } from "@/lib/query-keys";

const HOME = [...MONEY_VIEWS, qk.goals.all, qk.reminders.all];

const home = spaced(() => {
  // The sync engine refetches after its push; doing it here too would briefly hide the change being sent.
  if (useOutbox.getState().syncing) return;
  for (const queryKey of HOME)
    void queryClient.invalidateQueries({ queryKey }, { cancelRefetch: false });
}, 10_000);

/** Agents add entries from elsewhere, so the home page refetches each time the user comes to it. */
export function useFreshHome() {
  const restoring = useIsRestoring();
  useEffect(() => {
    if (restoring) return;
    const arrive = () => {
      if (document.visibilityState === "visible") home.ask();
      else home.cancel();
    };
    arrive();
    window.addEventListener("focus", arrive);
    document.addEventListener("visibilitychange", arrive);
    return () => {
      home.cancel();
      window.removeEventListener("focus", arrive);
      document.removeEventListener("visibilitychange", arrive);
    };
  }, [restoring]);
}
