import type { SceneHandle } from "./scene";

let running: SceneHandle | null = null;
let generation = 0;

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
    if (me.handle && running === me.handle) running = null;
  });
  if (!me.done) running = me.handle;
}

export function stopChristmasScene() {
  generation++;
  running?.stop();
  running = null;
}
