import { useEffect } from "react";

import { usePublicConfig } from "@/hooks/use-passkeys";

import {
  playChristmasScene,
  stopChristmasScene,
} from "./christmas-scene/christmas-scene";
import { playFestival, stopFestival } from "./festival-scene/festival-scene";

export function SeasonScene() {
  const scene = usePublicConfig().data?.scene ?? null;

  useEffect(() => {
    if (!scene) return;
    const t = setTimeout(() => {
      if (scene === "christmas") void playChristmasScene();
      else void playFestival(scene);
    }, 700);
    return () => {
      clearTimeout(t);
      if (scene === "christmas") stopChristmasScene();
      else stopFestival();
    };
  }, [scene]);

  return null;
}
