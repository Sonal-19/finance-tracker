import { useEffect } from "react";

import { usePublicConfig } from "@/hooks/use-passkeys";

import {
  playChristmasScene,
  stopChristmasScene,
} from "./christmas-scene/christmas-scene";
import { playFestival, stopFestival } from "./festival-scene/festival-scene";

/**
 * The dashboard's festival scene (System config → Christmas / New Year /
 * Diwali / Holi / Eid scene): while the admin has one on, it plays every
 * time the dashboard opens. The server picks one a day (`scene`, from
 * `sceneFor` in `$/lib/utils/festivals`). Draws nothing otherwise; each
 * scene's code loads only when it plays.
 */
export function SeasonScene() {
  const scene = usePublicConfig().data?.scene ?? null;

  useEffect(() => {
    if (!scene) return;
    // Let the dashboard paint first.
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
