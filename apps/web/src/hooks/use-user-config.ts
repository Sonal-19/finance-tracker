import { themeCss } from "$/lib/utils/theme";
import { resolvePalette } from "$/lib/utils/theme-checks";
import { THEME_MODES } from "$/lib/utils/theme-tokens";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo } from "react";
import { toast } from "sonner";

import { usePublicConfig } from "@/hooks/use-passkeys";
import { api, call, callMsg } from "@/lib/api";
import { qk } from "@/lib/query-keys";
import { useAuthStore } from "@/stores/auth-store";
import {
  type ThemeVars,
  useThemePreview,
  useThemeStore,
} from "@/stores/theme-store";

type ConfigPatch = NonNullable<Parameters<typeof api.profile.config.patch>[0]>;
export type UserConfig = NonNullable<
  Awaited<ReturnType<typeof fetchUserConfig>>
>;

const KEY = qk.profile.config;
const fetchUserConfig = () => call(api.profile.config.get());

export function useUserConfig() {
  const signedIn = useAuthStore((s) => !!s.user);
  return useQuery({
    queryKey: KEY,
    queryFn: fetchUserConfig,
    enabled: signedIn,
    staleTime: 30_000,
  });
}

export function useSaveUserConfig({ quiet = false } = {}) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (patch: ConfigPatch) =>
      callMsg(api.profile.config.patch(patch)),
    onMutate: async (patch) => {
      await qc.cancelQueries({ queryKey: KEY });
      const before = qc.getQueryData<UserConfig>(KEY);
      if (before) {
        const next = { ...before } as Record<string, unknown>;
        for (const [group, value] of Object.entries(patch))
          next[group] =
            group === "SHORTCUTS"
              ? value
              : {
                  ...(before[group as keyof UserConfig] as object),
                  ...value,
                };
        qc.setQueryData(KEY, next);
      }
      return { before };
    },
    onSuccess: ({ message, data }, patch) => {
      if (!quiet) toast.success(message);
      qc.setQueryData(KEY, data);
      if (patch.CHAT) void qc.invalidateQueries({ queryKey: qk.chat.all });
    },
    onError: (e, _patch, ctx) => {
      if (ctx?.before) qc.setQueryData(KEY, ctx.before);
      toast.error(e.message);
    },
  });
}

export function useThemeSync() {
  const admin = usePublicConfig().data?.theme;
  const signedIn = useAuthStore((s) => !!s.user);
  const config = useUserConfig().data;
  const user = signedIn ? config?.THEME : undefined;
  const preview = useThemePreview((s) => s.preview);
  const { setTheme, setSystemDark, setVars, setGlass } =
    useThemeStore.getState();

  useEffect(() => {
    if (user?.MODE) setTheme(user.MODE);
  }, [user?.MODE, setTheme]);
  useEffect(() => {
    if (user?.SYSTEM_DARK) setSystemDark(user.SYSTEM_DARK);
  }, [user?.SYSTEM_DARK, setSystemDark]);
  useEffect(() => {
    if (user?.GLASS) setGlass(user.GLASS);
  }, [user?.GLASS, setGlass]);

  const vars = useMemo(() => {
    const a = preview && "admin" in preview ? preview.admin : admin;
    const u = preview && "user" in preview ? preview.user : user;
    return Object.fromEntries(
      THEME_MODES.map((m) => [m, themeCss(resolvePalette(m, a, u), m)]),
    ) as ThemeVars;
  }, [admin, user, preview]);
  const key = JSON.stringify(vars);
  useEffect(() => {
    if (JSON.stringify(useThemeStore.getState().vars) !== key) setVars(vars);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` is `vars` serialised: only a real change re-applies the theme
  }, [key]);
}

export function useThemeChoice() {
  const theme = useThemeStore((s) => s.theme);
  const systemDark = useThemeStore((s) => s.systemDark);
  const glass = useThemeStore((s) => s.glass);
  const signedIn = useAuthStore((s) => !!s.user);
  const save = useSaveUserConfig({ quiet: true });
  return {
    theme,
    systemDark,
    glass,
    setGlass: (GLASS: typeof glass) => {
      useThemeStore.getState().setGlass(GLASS);
      if (signedIn) save.mutate({ THEME: { GLASS } });
    },
    setTheme: (MODE: typeof theme) => {
      useThemeStore.getState().setTheme(MODE);
      if (signedIn) save.mutate({ THEME: { MODE } });
    },
    setSystemDark: (SYSTEM_DARK: typeof systemDark) => {
      useThemeStore.getState().setSystemDark(SYSTEM_DARK);
      if (signedIn) save.mutate({ THEME: { SYSTEM_DARK } });
    },
  };
}
