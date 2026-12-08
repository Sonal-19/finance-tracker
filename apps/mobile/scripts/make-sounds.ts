/**
 * Builds the "saved" sounds played by `FtSounds.playSound` (lib/sounds.ts),
 * into the native module: ios/sounds/ and android/src/main/res/raw/.
 * They are synthesized here, so they're ours: no licence to track.
 *
 *   bun apps/mobile/scripts/make-sounds.ts
 *
 * saved_income.wav:  a bright rising bell arpeggio (G5 → C6 → E6), money in.
 * saved_expense.wav: a soft, warm two-note marimba tap (A5 → E5), done but calm.
 */
import { join } from "node:path";

const RATE = 44_100;
const MODULE = join(import.meta.dir, "../modules/ft-native");
const OUT = [
  join(MODULE, "ios/sounds"),
  join(MODULE, "android/src/main/res/raw"),
];

type Note = {
  freq: number;
  /** Seconds from the start. */
  at: number;
  /** Seconds for the sound to fall by ~63%. */
  decay: number;
  gain: number;
  /** [frequency multiple, level, decay multiple] */
  partials: [number, number, number][];
};

/** Bell: a slightly inharmonic shimmer that fades faster than the tone. */
const BELL: Note["partials"] = [
  [1, 1, 1],
  [2, 0.28, 0.55],
  [3.01, 0.1, 0.35],
  [4.17, 0.04, 0.2],
];
/** Marimba: round fundamental, a woody 4th partial that dies at once. */
const MARIMBA: Note["partials"] = [
  [1, 1, 1],
  [3.93, 0.16, 0.18],
  [9.2, 0.03, 0.06],
];

function render(notes: Note[], seconds: number, peak: number) {
  const n = Math.round(seconds * RATE);
  const out = new Float32Array(n);
  for (const note of notes) {
    const start = Math.round(note.at * RATE);
    for (let i = start; i < n; i++) {
      const t = (i - start) / RATE;
      // 4 ms attack so the start doesn't click.
      const attack = Math.min(1, t / 0.004);
      let v = 0;
      for (const [mul, level, dmul] of note.partials)
        v +=
          level *
          Math.exp(-t / (note.decay * dmul)) *
          Math.sin(2 * Math.PI * note.freq * mul * t);
      out[i]! += note.gain * attack * v;
    }
  }
  // 30 ms fade out at the very end, then normalise to `peak`.
  const tail = Math.round(0.03 * RATE);
  for (let i = 0; i < tail; i++) out[n - 1 - i]! *= i / tail;
  let max = 0;
  for (const v of out) max = Math.max(max, Math.abs(v));
  for (let i = 0; i < n; i++) out[i] = (out[i]! / max) * peak;
  return out;
}

function wav(samples: Float32Array) {
  const data = samples.length * 2;
  const buf = Buffer.alloc(44 + data);
  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + data, 4);
  buf.write("WAVE", 8);
  buf.write("fmt ", 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); // PCM
  buf.writeUInt16LE(1, 22); // mono
  buf.writeUInt32LE(RATE, 24);
  buf.writeUInt32LE(RATE * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36);
  buf.writeUInt32LE(data, 40);
  samples.forEach((v, i) => {
    buf.writeInt16LE(
      Math.round(Math.max(-1, Math.min(1, v)) * 32_767),
      44 + i * 2,
    );
  });
  return buf;
}

const income = render(
  [
    { freq: 783.99, at: 0, decay: 0.32, gain: 0.8, partials: BELL },
    { freq: 1046.5, at: 0.075, decay: 0.34, gain: 0.75, partials: BELL },
    { freq: 1318.51, at: 0.15, decay: 0.45, gain: 0.85, partials: BELL },
  ],
  0.95,
  0.5,
);
const expense = render(
  [
    { freq: 880, at: 0, decay: 0.12, gain: 0.85, partials: MARIMBA },
    { freq: 659.25, at: 0.085, decay: 0.18, gain: 1, partials: MARIMBA },
  ],
  0.55,
  0.5,
);

for (const dir of OUT) {
  await Bun.write(join(dir, "saved_income.wav"), wav(income));
  await Bun.write(join(dir, "saved_expense.wav"), wav(expense));
}
