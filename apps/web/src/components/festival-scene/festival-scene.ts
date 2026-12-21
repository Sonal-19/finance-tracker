import { celebratedYear, type FestivalTheme } from "$/lib/utils/festivals";

import { playSceneTune, type Tune } from "../scene-tune";
import type { FestivalHandle } from "./engine";

let running: FestivalHandle | null = null;
/** The show's tune (../scene-tune.ts), stopped with it. */
let tune: Tune | null = null;
/** Bumped by every stop, so a play still loading its chunk is dropped. */
let generation = 0;

/** Plays a festival show now. `force` plays it under reduced motion too
 * (the admin's Preview). */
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
  // No canvas ends it at once: then there's no music over nothing.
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
