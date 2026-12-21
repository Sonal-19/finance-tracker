import { celebratedYear } from "$/lib/utils/festivals";
import { useQuery } from "@tanstack/react-query";
import { useIsFocused } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { AppState } from "react-native";

import { FtChristmas, FtFestival } from "../../modules/ft-native";
import { api, call } from "./api";

/**
 * Home's festival scene (web System config → Christmas / New Year / Diwali /
 * Holi / Eid scene; the web's `components/season-scene.tsx`): while the
 * admin has one on, it plays each time Home comes into view (a tab switch
 * back, a return from the background). The server picks one a day
 * (`scene`, from `sceneFor` in `$/lib/utils/festivals`).
 * - Christmas: 3D trees, gifts, snow and Santa (`FtChristmas`: SceneKit on iPhone, a
 *   small 3D renderer on Android).
 * - New Year, Diwali, Holi, Eid: the festival show (`FtFestival`: a SwiftUI
 *   Canvas on iPhone, a Canvas View on Android).
 * Drawn natively over the app; touches pass through. Off under Reduce
 * Motion / Remove animations.
 *
 * Returns `stop`, which fades the scene out early: Home calls it when a
 * drag starts on Android, where the scene is drawn on the UI thread and
 * scrolling under it stuttered.
 */
export function useSeasonScene() {
  const config = useQuery({
    // Shared with theme-sync's read of the same public config.
    queryKey: ["auth", "config"],
    queryFn: () => call(api.auth.config.get()),
    staleTime: 60_000,
  });
  const scene = config.data?.scene ?? null;
  const focused = useIsFocused();
  const [active, setActive] = useState(AppState.currentState === "active");
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) =>
      setActive(s === "active"),
    );
    return () => sub.remove();
  }, []);

  // Re-check on each visit, so the admin switching it off takes effect at
  // once rather than when the (persisted) cache next goes stale.
  const { isStale, refetch } = config;
  useEffect(() => {
    if (focused && active && isStale) void refetch();
  }, [focused, active, isStale, refetch]);

  useEffect(() => {
    if (!scene || !focused || !active) return;
    // Let the screen settle (and the launch owl lift) first.
    const t = setTimeout(() => {
      if (scene === "christmas") FtChristmas?.play(false);
      else FtFestival?.play(scene, celebratedYear(), false);
    }, 900);
    return () => {
      clearTimeout(t);
      if (scene === "christmas") FtChristmas?.stop();
      else FtFestival?.stop();
    };
  }, [scene, focused, active]);

  return useCallback(() => {
    if (scene === "christmas") FtChristmas?.stop();
    else if (scene) FtFestival?.stop();
  }, [scene]);
}
