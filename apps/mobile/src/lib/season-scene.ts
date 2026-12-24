import { celebratedYear } from "$/lib/utils/festivals";
import { useQuery } from "@tanstack/react-query";
import { useIsFocused } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { AppState } from "react-native";

import { FtChristmas, FtFestival } from "../../modules/ft-native";
import { api, call } from "./api";

export function useSeasonScene() {
  const config = useQuery({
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

  const { isStale, refetch } = config;
  useEffect(() => {
    if (focused && active && isStale) void refetch();
  }, [focused, active, isStale, refetch]);

  useEffect(() => {
    if (!scene || !focused || !active) return;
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
