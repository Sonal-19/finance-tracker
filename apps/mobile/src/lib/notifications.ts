import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert } from "react-native";

import { api, call } from "./api";
import { haptic } from "./haptics";
import { isGuest } from "./session";

/**
 * The inbox (`/api/notifications`): reminders, payments people report and
 * shared changes, the same list as the web's bell. Removing only hides one
 * (the server keeps it so the same reminder is never sent twice).
 */

const fetchInbox = () => call(api.notifications.get());
export type Inbox = Awaited<ReturnType<typeof fetchInbox>>;
export type Notice = Inbox["items"][number];

export const inboxKey = ["notifications"] as const;

export const useInbox = () =>
  useQuery({
    queryKey: inboxKey,
    queryFn: fetchInbox,
    enabled: !isGuest(),
    refetchInterval: 60_000,
  });

type Change =
  | { kind: "read"; ids?: number[] }
  | { kind: "unread"; ids: number[] }
  | { kind: "remove"; id: number }
  | { kind: "clear" };

/** Applies a change to the cached inbox at once, then sends it. */
export function useInboxChange() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (c: Change) =>
      c.kind === "read"
        ? call(api.notifications.read.post({ ids: c.ids }))
        : c.kind === "unread"
          ? call(api.notifications.unread.post({ ids: c.ids }))
          : c.kind === "remove"
            ? call(api.notifications({ id: c.id }).delete())
            : call(api.notifications.delete()),
    onMutate: async (c) => {
      await qc.cancelQueries({ queryKey: inboxKey });
      const before = qc.getQueryData<Inbox>(inboxKey);
      if (before) {
        const now = new Date().toISOString();
        let items = before.items;
        if (c.kind === "read")
          items = items.map((n) =>
            !c.ids || c.ids.includes(n.id)
              ? { ...n, readAt: n.readAt ?? (now as never) }
              : n,
          );
        if (c.kind === "unread")
          items = items.map((n) =>
            c.ids.includes(n.id) ? { ...n, readAt: null } : n,
          );
        if (c.kind === "remove") items = items.filter((n) => n.id !== c.id);
        if (c.kind === "clear") items = [];
        qc.setQueryData<Inbox>(inboxKey, {
          items,
          unread: items.filter((n) => !n.readAt).length,
        });
      }
      return { before };
    },
    onError: (e: Error, _c, ctx) => {
      if (ctx?.before) qc.setQueryData(inboxKey, ctx.before);
      haptic("error");
      Alert.alert("Couldn't update", e.message);
    },
    onSettled: () => void qc.invalidateQueries({ queryKey: inboxKey }),
  });
}
