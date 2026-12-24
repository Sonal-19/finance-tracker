import type { SceneName } from "$/lib/utils/festivals";

const src = (scene: SceneName) =>
  `/sounds/festive-${scene.replace("_", "-")}.mp3`;
const MIN_LEFT = 1;

type Ctor = typeof AudioContext;

let ctx: AudioContext | null = null;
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

function fetchBytes(scene: SceneName) {
  let p = bytes.get(scene);
  if (!p) {
    p = fetch(src(scene))
      .then((r) => (r.ok ? r.arrayBuffer() : null))
      .catch(() => null)
      .then((b) => {
        if (!b) bytes.delete(scene);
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
