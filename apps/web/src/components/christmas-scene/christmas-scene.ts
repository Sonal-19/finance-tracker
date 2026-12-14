import type { SceneHandle } from "./scene";

let running: SceneHandle | null = null;
/** Bumped by every stop, so a play still loading three.js is dropped. */
let generation = 0;

/** Plays the 3D Christmas scene now. `force` plays it under reduced motion
 * too (the admin's Preview). */
export async function playChristmasScene(force = false) {
  if (running) return;
  if (!force && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches)
    return;
  const mine = ++generation;
  const { startChristmasScene } = await import("./scene");
  if (mine !== generation || running) return;
  const me: { handle?: SceneHandle; done?: boolean } = {};
  me.handle = startChristmasScene(() => {
    me.done = true;
    // A scene stopped early finishes later: don't forget a newer one.
    if (me.handle && running === me.handle) running = null;
  });
  // No WebGL ends it at once.
  if (!me.done) running = me.handle;
}

export function stopChristmasScene() {
  generation++;
  running?.stop();
  running = null;
}
