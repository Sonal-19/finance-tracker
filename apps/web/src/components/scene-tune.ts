/**
 * The festival scenes' tunes (`public/sounds/festive-<scene>.mp3`, the same
 * tracks the apps play from `festive_<scene>.m4a`, made by
 * `apps/mobile/scripts/festive-sounds.ts`), each timed to its scene: music
 * and effects only, no voice. The Christmas scene (christmas-scene/) and the
 * festival shows (festival-scene/) start theirs once they really draw and
 * stop it with the scene.
 *
 * Played through Web Audio. Browsers keep a page silent until it has been
 * touched: after signing in it has, so the tune starts with the scene; on a
 * fresh load it starts at the first tap or key press, in step with the
 * scene (it skips what was missed) rather than from the top.
 */
import type { SceneName } from "$/lib/utils/festivals";

const src = (scene: SceneName) =>
  `/sounds/festive-${scene.replace("_", "-")}.mp3`;
/** Don't bother starting with less than this left of the tune. */
const MIN_LEFT = 1;

type Ctor = typeof AudioContext;

let ctx: AudioContext | null = null;
/** Per scene, fetched once (again after a failure). */
const bytes = new Map<SceneName, Promise<ArrayBuffer | null>>();
const buffers = new Map<SceneName, Promise<AudioBuffer | null>>();

function context() {
  if (ctx) return ctx;
  const C: Ctor | undefined =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: Ctor }).webkitAudioContext;
  if (!C) return null;
  try {
    ctx = new C();
  } catch {
    return null;
  }
  return ctx;
}

/** Fetching needs no unlocked page, so it starts at once. */
function fetchBytes(scene: SceneName) {
  let p = bytes.get(scene);
  if (!p) {
    p = fetch(src(scene))
      .then((r) => (r.ok ? r.arrayBuffer() : null))
      .catch(() => null)
      .then((b) => {
        if (!b) bytes.delete(scene); // try again next time
        return b;
      });
    bytes.set(scene, p);
  }
  return p;
}

function decode(c: AudioContext, scene: SceneName) {
  let p = buffers.get(scene);
  if (!p) {
    p = fetchBytes(scene)
      // decodeAudioData detaches its input: give it a copy.
      .then((b) => (b ? c.decodeAudioData(b.slice(0)) : null))
      .catch(() => null)
      .then((b) => {
        if (!b) buffers.delete(scene);
        return b;
      });
    buffers.set(scene, p);
  }
  return p;
}

export type Tune = { stop(): void };

/** Starts `scene`'s tune with the scene; `stop()` fades it out. */
export function playSceneTune(scene: SceneName): Tune {
  const c = context();
  if (!c) return { stop() {} };
  const startedAt = performance.now();
  const unlockOn = ["pointerdown", "keydown", "touchend"] as const;
  let stopped = false;
  let source: AudioBufferSourceNode | null = null;
  let gain: GainNode | null = null;

  const unlisten = () => {
    for (const e of unlockOn) window.removeEventListener(e, unlock, true);
  };

  const start = async () => {
    const buf = await decode(c, scene);
    // Both the first resume and a tap can get here: start once.
    if (!buf || stopped || source || c.state !== "running") return;
    const at = (performance.now() - startedAt) / 1000;
    if (at > buf.duration - MIN_LEFT) return;
    source = c.createBufferSource();
    source.buffer = buf;
    gain = c.createGain();
    source.connect(gain).connect(c.destination);
    source.start(0, at);
  };

  const unlock = () => {
    unlisten();
    c.resume()
      .then(start)
      .catch(() => {});
  };

  void fetchBytes(scene);
  if (c.state === "running") void start();
  else {
    // Allowed already (the page was touched): this resumes it.
    c.resume()
      .then(() => (c.state === "running" ? start() : undefined))
      .catch(() => {});
    for (const e of unlockOn)
      window.addEventListener(e, unlock, { capture: true, passive: true });
  }

  return {
    stop() {
      if (stopped) return;
      stopped = true;
      unlisten();
      if (!source || !gain) return;
      gain.gain.setTargetAtTime(0, c.currentTime, 0.12);
      source.stop(c.currentTime + 0.6);
    },
  };
}
