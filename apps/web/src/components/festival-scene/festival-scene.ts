import { celebratedYear, type FestivalTheme } from "$/lib/utils/festivals";

import { playSceneTune, type Tune } from "../scene-tune";
import type { FestivalHandle } from "./engine";

let running: FestivalHandle | null = null;
let tune: Tune | null = null;
let generation = 0;

export async function playFestival(theme: FestivalTheme, force = false) {
  if (running) return;
  if (!force && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches)
    return;
  const mine = ++generation;
  const [{ startFestival }, { lookFor }] = await Promise.all([
    import("./engine"),
    import("./programmes"),
  ]);
  if (mine !== generation || running) return;
  const me: { handle?: FestivalHandle; done?: boolean } = {};
  me.handle = startFestival(lookFor(theme, celebratedYear()), () => {
    me.done = true;
    if (me.handle && running === me.handle) {
      running = null;
      tune?.stop();
      tune = null;
    }
  });
  if (!me.done) {
    running = me.handle;
    tune?.stop();
    tune = playSceneTune(theme);
  }
}

export function stopFestival() {
  generation++;
  running?.stop();
  running = null;
  tune?.stop();
  tune = null;
}
