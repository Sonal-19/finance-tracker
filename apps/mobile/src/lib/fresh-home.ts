import { spaced } from "$/lib/utils/spaced";
import { useIsRestoring } from "@tanstack/react-query";
import { useFocusEffect } from "expo-router";
import { useCallback } from "react";
import { AppState } from "react-native";

import { queryClient } from "./cache";
import { useOutbox } from "./outbox";
import { isGuest } from "./session";

const HOME = [
  "transactions",
  "reports",
  "budgets",
  "accounts",
  "categories",
  "books",
  "events",
  "recurring",
  "reminders",
  "notifications",
];

const home = spaced(() => {
  // The outbox refetches after its push; doing it here too would briefly hide the change being sent.
  if (isGuest() || useOutbox.getState().syncing) return;
  for (const key of HOME)
    void queryClient.invalidateQueries(
      { queryKey: [key] },
      { cancelRefetch: false },
    );
}, 10_000);

/** Agents add entries from elsewhere, so the home tab refetches each time the user comes to it. */
export function useFreshHome() {
  const restoring = useIsRestoring();
  useFocusEffect(
    useCallback(() => {
      if (restoring) return;
      home.ask();
      const sub = AppState.addEventListener("change", (s) =>
        s === "active" ? home.ask() : home.cancel(),
      );
      return () => {
        home.cancel();
        sub.remove();
      };
    }, [restoring]),
  );
}
