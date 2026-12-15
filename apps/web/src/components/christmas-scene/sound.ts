/**
 * The Christmas scene's tune (`public/sounds/festive-christmas.mp3`, the
 * same track the apps play from `festive_christmas.m4a`): "We Wish You a
 * Merry Christmas" on celesta with sleigh bells, a shimmer as the trees rise
 * and pops for the gifts, timed to the scene (9 s). Music only, no voice.
 *
 * Played through Web Audio. Browsers keep a page silent until it has been
 * touched: after signing in it has, so the tune starts with the scene; on a
 * fresh load it starts at the first tap or key press, in step with the
 * scene (it skips what was missed) rather than from the top.
 */

const SRC = "/sounds/festive-christmas.mp3";
/** Don't bother starting with less than this left of the tune. */
const MIN_LEFT = 1;

type Ctor = typeof AudioContext;

let ctx: AudioContext | null = null;
let bytes: Promise<ArrayBuffer | null> | null = null;
let buffer: Promise<AudioBuffer | null> | null = null;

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

/** Fetched once; fetching needs no unlocked page, so it starts at once. */
function fetchBytes() {
  bytes ??= fetch(SRC)
    .then((r) => (r.ok ? r.arrayBuffer() : null))
    .catch(() => null)
    .then((b) => {
      if (!b) bytes = null; // try again next time
      return b;
    });
  return bytes;
}

function decode(c: AudioContext) {
  buffer ??= fetchBytes()
    // decodeAudioData detaches its input: give it a copy.
    .then((b) => (b ? c.decodeAudioData(b.slice(0)) : null))
    .catch(() => null)
    .then((b) => {
      if (!b) buffer = null;
      return b;
    });
  return buffer;
}

export type Tune = { stop(): void };

/** Starts the tune with the scene; `stop()` fades it out. */
export function playChristmasTune(): Tune {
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
    const buf = await decode(c);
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

  void fetchBytes();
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
