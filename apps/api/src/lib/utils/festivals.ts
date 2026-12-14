/**
 * The dashboard's festival scenes (web System config, the web's
 * `components/season-scene.tsx`, the apps' `lib/season-scene.ts`). Shared
 * code: pure, no server-only imports.
 *
 * - christmas: 3D trees and gifts (three.js / SceneKit / Android renderer)
 * - new_year, diwali, holi, eid: the festival show (fireworks, diyas,
 *   colour clouds, crescent moon...; `festival-scene/` on the web,
 *   `FtFestival` in the apps)
 */
export const SCENES = [
  "new_year",
  "diwali",
  "holi",
  "eid",
  "christmas",
] as const;
export type SceneName = (typeof SCENES)[number];
/** The shows drawn by the festival engine (everything but Christmas). */
export type FestivalTheme = Exclude<SceneName, "christmas">;

/** Each scene's SYSTEM_CONFIG key. */
export const SCENE_KEYS = {
  christmas: "CHRISTMAS_SCENE",
  new_year: "NEW_YEAR_SCENE",
  diwali: "DIWALI_SCENE",
  holi: "HOLI_SCENE",
  eid: "EID_SCENE",
} as const satisfies Record<SceneName, string>;

type SceneWindow = { ENABLED: boolean; START_DATE: string; END_DATE: string };

/**
 * The scene to play on `day` ("yyyy-MM-dd"), or null. When several are on,
 * the one whose window started last wins (a dated festival beats an
 * open-ended one); a tie goes by SCENES' order.
 */
export function sceneFor(
  config: Record<(typeof SCENE_KEYS)[SceneName], SceneWindow>,
  day: string,
): SceneName | null {
  let best: SceneName | null = null;
  let bestStart = "";
  for (const name of SCENES) {
    const s = config[SCENE_KEYS[name]];
    const on =
      s.ENABLED &&
      (!s.START_DATE || s.START_DATE <= day) &&
      (!s.END_DATE || day <= s.END_DATE);
    if (on && (best === null || s.START_DATE > bestStart)) {
      best = name;
      bestStart = s.START_DATE;
    }
  }
  return best;
}

/** The year the New Year scene celebrates: the coming one through
 * December, the new one from January (Asia/Kolkata). */
export function celebratedYear(now = new Date()): number {
  const [year, month] = now
    .toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" })
    .split("-")
    .map(Number);
  return (year ?? now.getFullYear()) + (month === 12 ? 1 : 0);
}
