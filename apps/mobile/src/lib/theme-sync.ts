import type { ThemeColors } from "$/lib/utils/theme";
import { useQuery } from "@tanstack/react-query";
import * as SystemUI from "expo-system-ui";
import { useEffect } from "react";
import { Alert, Appearance } from "react-native";

import { api, call } from "./api";
import { queryClient } from "./cache";
import { haptic } from "./haptics";
import { isGuest } from "./session";
import { type ThemePrefs, useColors, useThemeStore } from "./theme";

export const CONFIG_KEY = ["profile", "config"] as const;

/**
 * Applies the theme to everything native (headers, sheets, alerts, keyboard,
 * SF Symbols follow `Appearance`; the root view behind screens and sheets
 * gets the page colour), and keeps it in step with the server: the admin's
 * colours for everyone, the user's own choice with an account.
 */
export function useThemeSync(signedIn: boolean) {
  const mode = useThemeStore((s) => s.mode);
  const c = useColors();

  useEffect(() => {
    // AMOLED is a dark interface with a black palette on top.
    Appearance.setColorScheme(
      mode === "system" ? "unspecified" : mode === "light" ? "light" : "dark",
    );
  }, [mode]);

  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(c.background).catch(() => {});
  }, [c.background]);

  const admin = useQuery(
    {
      queryKey: ["auth", "config"],
      queryFn: () => call(api.auth.config.get()),
      staleTime: 60 * 60_000,
    },
    // Runs in RootLayout, above the QueryClientProvider it renders.
    queryClient,
  );
  useEffect(() => {
    if (admin.data) useThemeStore.getState().set({ admin: admin.data.theme });
  }, [admin.data]);

  const mine = useQuery(
    {
      queryKey: CONFIG_KEY,
      queryFn: () => call(api.profile.config.get()),
      enabled: signedIn,
    },
    queryClient,
  );
  useEffect(() => {
    const t = mine.data?.THEME;
    if (!t || !signedIn) return;
    useThemeStore.getState().set({
      mode: t.MODE,
      systemDark: t.SYSTEM_DARK,
      user: {
        PRESET: t.PRESET,
        LIGHT: t.LIGHT,
        DARK: t.DARK,
        AMOLED: t.AMOLED,
      },
    });
  }, [mine.data, signedIn]);
}

type ThemePatch = Partial<Pick<ThemePrefs, "mode" | "systemDark">> & {
  colors?: Partial<ThemeColors>;
};

/**
 * Changes the theme at once on this iPhone, and saves it to the account
 * (shared with the web) when there is one. A refused save puts it back.
 */
export async function saveTheme(patch: ThemePatch) {
  const store = useThemeStore.getState();
  const before = {
    mode: store.mode,
    systemDark: store.systemDark,
    user: store.user,
  };
  const user = patch.colors ? { ...store.user, ...patch.colors } : store.user;
  store.set({
    ...(patch.mode && { mode: patch.mode }),
    ...(patch.systemDark && { systemDark: patch.systemDark }),
    user,
  });
  haptic("select");
  if (isGuest()) return;
  try {
    const saved = await call(
      api.profile.config.patch({
        THEME: {
          ...(patch.mode && { MODE: patch.mode }),
          ...(patch.systemDark && { SYSTEM_DARK: patch.systemDark }),
          ...patch.colors,
        },
      }),
    );
    queryClient.setQueryData(CONFIG_KEY, saved);
  } catch (e) {
    store.set(before);
    haptic("error");
    Alert.alert("Couldn't save the theme", (e as Error).message);
  }
}
