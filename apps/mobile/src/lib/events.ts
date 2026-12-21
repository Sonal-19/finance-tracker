import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert } from "react-native";

import { api, call } from "./api";
import { haptic } from "./haptics";
import { useIsGuest } from "./session";

/**
 * Events (a trip, a wedding, a festival): an occasion that groups spending.
 * They need an account (the server keeps them). Nothing about events shows
 * on Home or in the add sheet unless one is running right now: no empty
 * card, no "No event" choice. They're managed from Settings → Events.
 */

export const useEvents = () => {
  const guest = useIsGuest();
  return useQuery({
    queryKey: ["events"],
    queryFn: () => call(api.events.get()),
    enabled: !guest,
    staleTime: 60_000,
  });
};
export type EventItem = NonNullable<
  ReturnType<typeof useEvents>["data"]
>[number];

/** The event new entries are tagged to, while one is active and ongoing. */
export function useActiveEvent(): EventItem | null {
  const { data } = useEvents();
  return data?.find((e) => e.activeSince && e.status === "ongoing") ?? null;
}

export const useEvent = (id: number) =>
  useQuery({
    queryKey: ["events", id],
    queryFn: () => call(api.events({ id }).get()),
    enabled: id > 0,
  });

export type EventInput = {
  name: string;
  icon: string;
  color: string;
  startDate: string | null;
  endDate: string | null;
  /** Minor units (paise); null = no budget. */
  budget: number | null;
  note: string | null;
  activation: "active" | "inactive";
};

function useEventAction<V>(fn: (v: V) => Promise<unknown>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      haptic("success");
      return Promise.all(
        ["events", "transactions", "reports"].map((key) =>
          qc.invalidateQueries({ queryKey: [key] }),
        ),
      );
    },
    onError: (e) => {
      haptic("error");
      Alert.alert("Couldn't save", e.message);
    },
  });
}

export const useSaveEvent = () =>
  useEventAction(({ id, ...body }: EventInput & { id?: number }) =>
    id ? call(api.events({ id }).patch(body)) : call(api.events.post(body)),
  );

export const useSetEventActive = () =>
  useEventAction(({ id, active }: { id: number; active: boolean }) =>
    call(
      api.events({ id }).patch({ activation: active ? "active" : "inactive" }),
    ),
  );

export const useDeleteEvent = () =>
  useEventAction((id: number) => call(api.events({ id }).delete()));
