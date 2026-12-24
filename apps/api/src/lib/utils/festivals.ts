export const SCENES = [
  "new_year",
  "diwali",
  "holi",
  "eid",
  "christmas",
] as const;
export type SceneName = (typeof SCENES)[number];
export type FestivalTheme = Exclude<SceneName, "christmas">;

export const SCENE_KEYS = {
  christmas: "CHRISTMAS_SCENE",
  new_year: "NEW_YEAR_SCENE",
  diwali: "DIWALI_SCENE",
  holi: "HOLI_SCENE",
  eid: "EID_SCENE",
} as const satisfies Record<SceneName, string>;

type SceneWindow = { ENABLED: boolean; START_DATE: string; END_DATE: string };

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

export function celebratedYear(now = new Date()): number {
  const [year, month] = now
    .toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" })
    .split("-")
    .map(Number);
  return (year ?? now.getFullYear()) + (month === 12 ? 1 : 0);
}
