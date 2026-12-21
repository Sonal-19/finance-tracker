import { SHARE_DEFAULTS, type SharePrefs } from "$/lib/utils/share";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert } from "react-native";

import { api, call } from "./api";
import { haptic } from "./haptics";
import { usePrefs } from "./prefs";
import { useIsGuest } from "./session";
import { CONFIG_KEY } from "./theme-sync";

/**
 * What Share sends by default (`USER_CONFIG.SHARE`, the same on the web and
 * every phone): picture / text / both, the picture's look, and which parts
 * are shown. Guests keep theirs on the device. Saving is optimistic.
 */
export function useSharePrefs() {
  const guest = useIsGuest();
  const qc = useQueryClient();
  const guestShare = usePrefs((s) => s.guestShare);
  const q = useQuery({
    queryKey: CONFIG_KEY,
    queryFn: () => call(api.profile.config.get()),
    enabled: !guest,
  });
  const prefs: SharePrefs = {
    ...SHARE_DEFAULTS,
    ...(guest ? guestShare : q.data?.SHARE),
  };
  const save = useMutation({
    mutationFn: (patch: Partial<SharePrefs>) =>
      call(api.profile.config.patch({ SHARE: patch })),
    onMutate: (patch) => {
      const before = q.data;
      if (before)
        qc.setQueryData(CONFIG_KEY, {
          ...before,
          SHARE: { ...before.SHARE, ...patch },
        });
      return { before };
    },
    onSuccess: (saved) => qc.setQueryData(CONFIG_KEY, saved),
    onError: (e, _patch, ctx) => {
      if (ctx?.before) qc.setQueryData(CONFIG_KEY, ctx.before);
      haptic("error");
      Alert.alert("Couldn't save", e.message);
    },
  });
  const set = (patch: Partial<SharePrefs>) => {
    haptic("select");
    if (guest)
      usePrefs.getState().set({ guestShare: { ...guestShare, ...patch } });
    else save.mutate(patch);
  };
  return { prefs, set, ready: guest || !!q.data };
}
