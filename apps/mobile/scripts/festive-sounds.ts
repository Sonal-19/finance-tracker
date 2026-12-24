#!/usr/bin/env bun

import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { $ } from "bun";

const SR = 32000;
const LEN = 9;
const N = SR * LEN;
const TAU = Math.PI * 2;

const ROOT = join(import.meta.dir, "..");
const IOS = join(ROOT, "modules/ft-native/ios/Sounds");
const ANDROID = join(ROOT, "modules/ft-native/android/src/main/res/raw");
const WEB = join(ROOT, "../web/public/sounds");

let seed = 1;
function rnd() {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
}
const rr = (a: number, b: number) => a + (b - a) * rnd();
const noise = () => rnd() * 2 - 1;
const mtof = (m: number) => 440 * 2 ** ((m - 69) / 12);
const sec = (s: number) => Math.max(1, Math.floor(s * SR));

type Mix = {
  l: Float32Array;
  r: Float32Array;
  vl: Float32Array;
  vr: Float32Array;
};
const mix = (): Mix => ({
  l: new Float32Array(N),
  r: new Float32Array(N),
  vl: new Float32Array(N),
  vr: new Float32Array(N),
});

function put(
  m: Mix,
  t: number,
  sig: Float32Array,
  gain = 1,
  pan = 0,
  verb = 0.2,
) {
  const i0 = Math.round(t * SR);
  const a = ((pan + 1) * Math.PI) / 4;
  const gl = gain * Math.cos(a) * Math.SQRT2;
  const gr = gain * Math.sin(a) * Math.SQRT2;
  for (let i = 0; i < sig.length; i++) {
    const j = i0 + i;
    if (j < 0) continue;
    if (j >= N) break;
    const s = sig[i] as number;
    m.l[j] += s * gl;
    m.r[j] += s * gr;
    m.vl[j] += s * gl * verb;
    m.vr[j] += s * gr * verb;
  }
}

function edges(x: Float32Array, attack = 0.004, release = 0.02) {
  const a = sec(attack);
  const r = sec(release);
  for (let i = 0; i < Math.min(a, x.length); i++) x[i] *= i / a;
  for (let i = 0; i < Math.min(r, x.length); i++) x[x.length - 1 - i] *= i / r;
  return x;
}

function biquad(
  x: Float32Array,
  kind: "lp" | "hp" | "bp",
  f: number,
  q = Math.SQRT1_2,
) {
  const w = (TAU * Math.min(f, SR / 2 - 100)) / SR;
  const cs = Math.cos(w);
  const al = Math.sin(w) / (2 * q);
  let b0: number;
  let b1: number;
  let b2: number;
  if (kind === "lp") {
    b0 = (1 - cs) / 2;
    b1 = 1 - cs;
    b2 = b0;
  } else if (kind === "hp") {
    b0 = (1 + cs) / 2;
    b1 = -(1 + cs);
    b2 = b0;
  } else {
    b0 = al;
    b1 = 0;
    b2 = -al;
  }
  const a0 = 1 + al;
  const a1 = -2 * cs;
  const a2 = 1 - al;
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const x0 = x[i] as number;
    const y = (b0 * x0 + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
    x2 = x1;
    x1 = x0;
    y2 = y1;
    y1 = y;
    x[i] = y;
  }
  return x;
}

function hiss(dur: number, env: (t: number) => number) {
  const n = sec(dur);
  const x = new Float32Array(n);
  for (let i = 0; i < n; i++) x[i] = noise() * env(i / SR);
  return x;
}

function partials(
  f: number,
  dur: number,
  parts: readonly (readonly [number, number, number])[],
  opts: { bend?: (t: number) => number; vib?: number; attack?: number } = {},
) {
  const n = sec(dur);
  const x = new Float32Array(n);
  const mul = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    mul[i] =
      2 ** ((opts.bend?.(t) ?? 0) / 12) *
      (1 + (opts.vib ?? 0) * Math.sin(TAU * 5.5 * t) * Math.min(1, t * 3));
  }
  for (const [ratio, amp, decay] of parts) {
    const fr = f * ratio;
    if (fr > SR / 2 - 800) continue;
    let ph = rnd() * TAU;
    const k = Math.exp(-1 / (decay * SR));
    let e = amp;
    for (let i = 0; i < n; i++) {
      ph += (TAU * fr * (mul[i] as number)) / SR;
      x[i] += Math.sin(ph) * e;
      e *= k;
    }
  }
  return edges(x, opts.attack ?? 0.003, 0.03);
}

const celesta = (m: number, dur = 1.6) =>
  partials(mtof(m), dur, [
    [1, 1, 0.9],
    [2, 0.32, 0.35],
    [3, 0.1, 0.18],
    [4.02, 0.06, 0.1],
  ]);

const glock = (m: number, dur = 1.2) =>
  partials(mtof(m), dur, [
    [1, 1, 0.55],
    [2.76, 0.35, 0.12],
    [5.4, 0.15, 0.05],
  ]);

function pluck(
  m: number,
  dur: number,
  o: {
    bright?: number;
    sustain?: number;
    count?: number;
    bend?: (t: number) => number;
  } = {},
) {
  const bright = o.bright ?? 1.1;
  const sus = o.sustain ?? 1.2;
  const parts: [number, number, number][] = [];
  for (let k = 1; k <= (o.count ?? 14); k++) {
    parts.push([
      k * (1 + 0.0004 * k * k),
      1 / k ** bright,
      sus / (1 + 0.35 * (k - 1)),
    ]);
  }
  return partials(mtof(m), dur, parts, { bend: o.bend, attack: 0.002 });
}

function sitar(m: number, dur: number, meend = 0) {
  const parts: [number, number, number][] = [];
  for (let k = 1; k <= 22; k++) {
    parts.push([
      k * (1 + 0.0002 * k),
      (1 / k ** 0.75) * (k % 2 ? 1 : 0.8),
      1.4 / (1 + 0.06 * k),
    ]);
  }
  const x = partials(mtof(m), dur, parts, {
    bend: meend ? (t) => meend * Math.max(0, 1 - t / 0.14) : undefined,
    attack: 0.002,
  });
  for (let i = 0; i < x.length; i++) x[i] = Math.tanh((x[i] as number) * 0.6);
  return x;
}

function flute(m: number, dur: number, bend = 0) {
  const f = mtof(m);
  const x = partials(
    f,
    dur + 0.08,
    [
      [1, 1, 60],
      [2, 0.22, 60],
      [3, 0.07, 60],
    ],
    {
      vib: 0.006,
      attack: 0.05,
      bend: bend ? (t) => bend * Math.max(0, 1 - t / 0.08) : undefined,
    },
  );
  const breath = biquad(
    hiss(dur + 0.08, () => 0.12),
    "bp",
    f * 2,
    1.5,
  );
  const n = x.length;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const env = Math.min(1, t / 0.05) * Math.min(1, (dur + 0.08 - t) / 0.08);
    x[i] = ((x[i] as number) + (breath[i] ?? 0)) * env;
  }
  return x;
}

function pad(notes: number[], dur: number) {
  const n = sec(dur);
  const x = new Float32Array(n);
  for (const m of notes) {
    for (const d of [-0.004, 0.004]) {
      const f = mtof(m) * (1 + d);
      let ph = rnd();
      for (let i = 0; i < n; i++) {
        ph += f / SR;
        x[i] += (2 * (ph % 1) - 1) * 0.5;
      }
    }
  }
  biquad(x, "lp", 1400, 0.6);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    x[i] *= Math.min(1, t / 0.35) * Math.min(1, (dur - t) / 0.6) * 0.25;
  }
  return x;
}

const bigBell = (m: number) =>
  partials(mtof(m), 5, [
    [0.5, 0.5, 3.5],
    [1, 0.8, 2.8],
    [1.003, 0.4, 2.6],
    [1.19, 0.45, 2],
    [1.5, 0.35, 1.6],
    [2, 0.55, 1.4],
    [2.006, 0.3, 1.2],
    [2.52, 0.25, 0.8],
    [3.01, 0.15, 0.6],
    [4.07, 0.08, 0.3],
  ]);

function drum(
  f0: number,
  f1: number,
  decay: number,
  click: number,
  clickF: number,
) {
  const n = sec(decay * 5);
  const x = new Float32Array(n);
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const f = f1 + (f0 - f1) * Math.exp(-t / 0.03);
    ph += (TAU * f) / SR;
    x[i] = Math.sin(ph) * Math.exp(-t / decay);
  }
  const c = biquad(
    hiss(0.03, (t) => Math.exp(-t / 0.006)),
    "bp",
    clickF,
    1,
  );
  for (let i = 0; i < c.length; i++) x[i] += (c[i] as number) * click;
  return edges(x, 0.001, 0.01);
}

const dagga = () => drum(120, 58, 0.16, 0.6, 900);
const tilli = () => {
  const x = drum(520, 430, 0.045, 1.2, 3200);
  return x;
};
const dum = () => drum(90, 62, 0.22, 0.3, 300);
function tek() {
  const x = drum(380, 340, 0.03, 0.8, 4000);
  const j = jingle(5, 0.12);
  for (let i = 0; i < j.length && i < x.length; i++)
    x[i] += (j[i] as number) * 0.5;
  return x;
}

function jingle(count: number, len = 0.2) {
  const x = new Float32Array(sec(len + 0.1));
  for (let c = 0; c < count; c++) {
    const f = rr(3200, 5200);
    const s = partials(f, len, [
      [1, 1, 0.05],
      [1.48, 0.6, 0.035],
      [2.37, 0.4, 0.02],
    ]);
    const o = sec(rr(0, 0.06));
    for (let i = 0; i < s.length && o + i < x.length; i++)
      x[o + i] += (s[i] as number) * rr(0.3, 1);
  }
  const h = biquad(
    hiss(len, (t) => Math.exp(-t / 0.03) * 0.6),
    "hp",
    6500,
  );
  for (let i = 0; i < h.length; i++) x[i] += h[i] as number;
  return x;
}

function whistle(dur: number) {
  const n = sec(dur);
  const x = new Float32Array(n);
  let ph = 0;
  const f0 = rr(900, 1300);
  const f1 = f0 * rr(1.7, 2.2);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const p = t / dur;
    const f = f0 + (f1 - f0) * p + Math.sin(TAU * 31 * t) * 25;
    ph += (TAU * f) / SR;
    x[i] = Math.sin(ph) * Math.min(1, p * 4) * (1 - p) ** 0.4 * 0.5;
  }
  const rush = biquad(
    hiss(dur, (t) => (t / dur) * 0.35),
    "bp",
    2500,
    0.7,
  );
  for (let i = 0; i < n; i++) x[i] += rush[i] as number;
  return edges(x);
}

function bang(size = 1) {
  const body = biquad(
    hiss(1.6, (t) => Math.min(1, t / 0.002) * Math.exp(-t / (0.22 * size))),
    "lp",
    1800,
  );
  const crack = biquad(
    hiss(0.08, (t) => Math.exp(-t / 0.012)),
    "hp",
    2500,
  );
  const boom = drum(70, 34, 0.35 * size, 0, 100);
  for (let i = 0; i < body.length; i++) {
    body[i] =
      (body[i] as number) * 1.4 + (crack[i] ?? 0) * 0.8 + (boom[i] ?? 0) * 1.1;
  }
  return body;
}

function crackle(dur: number, count: number) {
  const x = new Float32Array(sec(dur + 0.05));
  for (let c = 0; c < count; c++) {
    const t = dur * rnd() ** 1.6;
    const click = biquad(
      hiss(0.004, (s) => Math.exp(-s / 0.001)),
      "hp",
      rr(1800, 5000),
    );
    const o = sec(t);
    const g = rr(0.3, 1) * (1 - t / dur);
    for (let i = 0; i < click.length && o + i < x.length; i++)
      x[o + i] += (click[i] as number) * g;
  }
  return x;
}

function whoosh(dur: number, from: number, to: number) {
  const n = sec(dur);
  const x = hiss(dur, (t) => Math.sin((Math.PI * t) / dur) ** 2);
  let y = 0;
  for (let i = 0; i < n; i++) {
    const p = i / n;
    const f = from * (to / from) ** p;
    const a = 1 - Math.exp((-TAU * f) / SR);
    y += a * ((x[i] as number) - y);
    x[i] = y * 2.2;
  }
  return x;
}

function reverb(x: Float32Array, offset: number) {
  const out = new Float32Array(N);
  const combs = [1116, 1188, 1277, 1356, 1422, 1491].map((d) =>
    Math.round(((d + offset) * SR) / 44100),
  );
  for (const d of combs) {
    const buf = new Float32Array(d);
    let p = 0;
    let lp = 0;
    for (let i = 0; i < N; i++) {
      const y = buf[p] as number;
      lp = y * 0.7 + lp * 0.3;
      buf[p] = (x[i] as number) + lp * 0.8;
      out[i] += y / combs.length;
      p = (p + 1) % d;
    }
  }
  for (const d of [556, 441, 341].map((d) =>
    Math.round(((d + offset) * SR) / 44100),
  )) {
    const buf = new Float32Array(d);
    let p = 0;
    for (let i = 0; i < N; i++) {
      const b = buf[p] as number;
      const v = out[i] as number;
      buf[p] = v + b * 0.5;
      out[i] = b - v * 0.5;
      p = (p + 1) % d;
    }
  }
  return out;
}

const soft = (x: number) => {
  const a = Math.abs(x);
  return a < 0.5
    ? x
    : Math.sign(x) * (0.5 + 0.22 * Math.tanh((a - 0.5) / 0.22));
};

function master(m: Mix) {
  const wl = reverb(m.vl, 0);
  const wr = reverb(m.vr, 23);
  const l = new Float32Array(N);
  const r = new Float32Array(N);
  let env = 0;
  for (let i = 0; i < N; i++) {
    const a = (m.l[i] as number) + (wl[i] as number) * 0.9;
    const b = (m.r[i] as number) + (wr[i] as number) * 0.9;
    const lev = Math.max(Math.abs(a), Math.abs(b));
    env = lev > env ? env + (lev - env) * 0.02 : env * 0.99985;
    const th = 0.5;
    const g = env > th ? (th + (env - th) / 3) / env : 1;
    l[i] = a * g;
    r[i] = b * g;
  }
  let sum = 0;
  const upTo = sec(7);
  for (let i = 0; i < upTo; i++)
    sum += ((l[i] as number) ** 2 + (r[i] as number) ** 2) / 2;
  const k = 10 ** (-12 / 20) / Math.sqrt(sum / upTo || 1);
  const fadeFrom = sec(7.8);
  for (let i = 0; i < N; i++) {
    const f =
      i < fadeFrom
        ? 1
        : Math.max(0, 1 - (i - fadeFrom) / (N - fadeFrom)) ** 1.5;
    const fi = Math.min(1, i / sec(0.01));
    l[i] = soft((l[i] as number) * k) * f * fi;
    r[i] = soft((r[i] as number) * k) * f * fi;
  }
  return { l, r };
}

function wav(l: Float32Array, r: Float32Array) {
  const data = Buffer.alloc(N * 4);
  for (let i = 0; i < N; i++) {
    data.writeInt16LE(
      Math.round(Math.max(-1, Math.min(1, l[i] as number)) * 32767),
      i * 4,
    );
    data.writeInt16LE(
      Math.round(Math.max(-1, Math.min(1, r[i] as number)) * 32767),
      i * 4 + 2,
    );
  }
  const h = Buffer.alloc(44);
  h.write("RIFF", 0);
  h.writeUInt32LE(36 + data.length, 4);
  h.write("WAVEfmt ", 8);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20);
  h.writeUInt16LE(2, 22);
  h.writeUInt32LE(SR, 24);
  h.writeUInt32LE(SR * 4, 28);
  h.writeUInt16LE(4, 32);
  h.writeUInt16LE(16, 34);
  h.write("data", 36);
  h.writeUInt32LE(data.length, 40);
  return Buffer.concat([h, data]);
}

function tune(
  notes: readonly (readonly [number, number])[],
  t0: number,
  beat: number,
  play: (m: number, t: number, len: number, i: number) => void,
) {
  let t = t0;
  notes.forEach(([m, b], i) => {
    if (m) play(m, t, b * beat, i);
    t += b * beat;
  });
  return t;
}

function christmas() {
  const m = mix();
  [67, 71, 74, 79, 83, 86, 91].forEach((n, i) => {
    put(m, 0.05 + i * 0.05, glock(n, 1), 0.12, -0.6 + i * 0.2, 0.5);
  });
  const beat = 0.26;
  const t0 = 0.3;
  const melody = [
    [62, 1],
    [67, 1],
    [67, 0.5],
    [69, 0.5],
    [67, 0.5],
    [66, 0.5],
    [64, 1],
    [64, 1],
    [64, 1],
    [69, 1],
    [69, 0.5],
    [71, 0.5],
    [69, 0.5],
    [67, 0.5],
    [66, 1],
    [62, 1],
    [62, 1],
    [71, 1],
    [71, 0.5],
    [72, 0.5],
    [71, 0.5],
    [69, 0.5],
    [67, 1],
    [64, 1],
    [62, 0.5],
    [62, 0.5],
    [64, 1],
    [69, 1],
    [66, 1],
    [67, 3],
  ] as const;
  tune(melody, t0, beat, (n, t, len) => {
    put(m, t, celesta(n + 12, Math.max(len + 0.8, 1.2)), 0.5, 0, 0.25);
    put(
      m,
      t,
      pluck(n, len + 0.4, { bright: 1.6, sustain: 0.8 }),
      0.16,
      0.1,
      0.2,
    );
  });
  const chords = [
    [43, [59, 62, 67]],
    [48, [60, 64, 67]],
    [50, [57, 62, 66]],
    [50, [57, 62, 66]],
    [52, [59, 64, 67]],
    [48, [60, 64, 67]],
    [50, [60, 62, 66]],
    [43, [59, 62, 67]],
  ] as const;
  chords.forEach(([bass, triad], bar) => {
    const t = t0 + beat + bar * 3 * beat;
    put(
      m,
      t,
      pluck(bass, 1, { bright: 2, sustain: 0.7, count: 8 }),
      0.45,
      -0.15,
      0.1,
    );
    if (bar < 7) {
      for (const b of [1, 2]) {
        for (const n of triad)
          put(m, t + b * beat, celesta(n, 0.5), 0.07, 0.25, 0.15);
      }
    } else {
      for (const n of triad) put(m, t, celesta(n + 12, 2.5), 0.12, 0, 0.4);
      put(m, t, pad([43, 55, 59, 62, 67], 2.5), 0.5, 0, 0.3);
    }
  });
  for (let t = t0; t < t0 + 25 * beat; t += beat) {
    put(m, t, jingle(9), 0.16, 0.45, 0.15);
    put(m, t + beat / 2, jingle(5), 0.08, 0.5, 0.15);
  }
  for (let i = 0; i < 5; i++) {
    const t = 1.05 + i * 0.16 + 0.12;
    const pan = [0, -0.35, 0.35, -0.6, 0.6][i] as number;
    put(m, t, drum(330, 160, 0.03, 0.4, 1500), 0.25, pan, 0.1);
    put(
      m,
      t + 0.02,
      glock([86, 88, 91, 93, 95][i] as number, 0.8),
      0.1,
      pan,
      0.4,
    );
  }
  return m;
}

const BANNER_IN = 1.1;
const CLIMB = 0.85;

function bannerShimmer(m: Mix, notes: readonly number[]) {
  notes.forEach((n, i) => {
    put(m, BANNER_IN + i * 0.035, glock(n, 1.1), 0.09, -0.5 + i * 0.18, 0.55);
  });
}

function cannonPop(m: Mix, at: number, pan: number, powder = false) {
  put(m, at, drum(180, 70, 0.07, 0.8, 2200), powder ? 0.22 : 0.3, pan, 0.15);
  put(
    m,
    at,
    whoosh(powder ? 1 : 0.7, 400, 2600),
    powder ? 0.3 : 0.18,
    pan,
    0.25,
  );
}

function newYear() {
  const m = mix();
  const beat = 0.34;
  const t0 = 0.35;
  const melody = [
    [60, 1],
    [65, 1.5],
    [65, 0.5],
    [65, 1],
    [69, 1],
    [67, 1.5],
    [65, 0.5],
    [67, 1],
    [69, 1],
    [65, 1.5],
    [62, 0.5],
    [62, 1],
    [60, 1],
    [65, 3],
  ] as const;
  tune(melody, t0, beat, (n, t, len) => {
    put(m, t, celesta(n + 12, len + 1.1), 0.42, 0, 0.35);
    put(m, t, glock(n + 24, 0.6), 0.05, 0.2, 0.4);
  });
  const bar = (i: number) => t0 + beat + i * 4 * beat;
  [
    [41, 53, 57, 60, 65],
    [48, 52, 55, 60, 64],
    [46, 50, 53, 58, 62],
    [41, 53, 57, 60, 65],
  ].forEach((notes, i) => {
    put(m, bar(i), pad(notes, i === 3 ? 2.3 : 4 * beat + 0.3), 0.55, 0, 0.35);
  });
  bannerShimmer(m, [77, 81, 84, 89, 93, 96]);
  for (let i = 0; i < 16; i++) {
    const at = 0.25 + i * 0.32 + 0.06;
    const big = i % 4 === 3;
    const pan = ((i * 0.618) % 1) * 1.6 - 0.8;
    if (i % 2 === 0) put(m, at, whistle(CLIMB - 0.05), 0.08, pan * 0.6, 0.2);
    put(
      m,
      at + CLIMB,
      bang(big ? rr(1, 1.2) : rr(0.55, 0.75)),
      big ? 0.5 : 0.24,
      pan,
      0.45,
    );
    if (big)
      put(
        m,
        at + CLIMB + 0.12,
        crackle(rr(0.9, 1.2), 60),
        0.28,
        -pan * 0.5,
        0.3,
      );
  }
  for (let i = 0; i < 4; i++) {
    const at = 4.9 + i * 0.08 + 0.95;
    const pan = [-0.6, 0.6, -0.2, 0.25][i] as number;
    put(m, at, bang(rr(1.1, 1.3)), 0.45, pan, 0.5);
  }
  put(m, 6.0, crackle(1.4, 140), 0.32, 0, 0.35);
  cannonPop(m, 0.9, -0.8);
  cannonPop(m, 0.95, 0.8);
  cannonPop(m, 3.6, -0.8);
  cannonPop(m, 3.65, 0.8);
  return m;
}

function diwali() {
  const m = mix();
  put(m, 0.08, bigBell(62), 0.5, -0.2, 0.5);
  put(m, 6.4, bigBell(74), 0.16, 0.3, 0.5);
  for (let t = 0.3, i = 0; t < 6.7; t += 0.55, i++) {
    const n = [57, 62, 62, 50][i % 4] as number;
    put(m, t, sitar(n, 2.6), 0.08, i % 2 ? 0.35 : -0.35, 0.3);
  }
  const phrase = [
    [69, 1, 0],
    [71, 1, 0],
    [73, 1, -1],
    [74, 2, -2],
    [73, 0.75, 0],
    [71, 0.75, 0],
    [69, 1.5, 0],
    [68, 0.75, 0],
    [69, 0.75, 0],
    [66, 1.5, -1],
    [64, 1, 0],
    [62, 3, -2],
  ] as const;
  let t = 0.75;
  for (const [n, b, meend] of phrase) {
    const len = b * 0.36;
    put(m, t, sitar(n, len + 1.2, meend), 0.42, 0.1, 0.25);
    t += len;
  }
  [86, 88, 90, 93, 95, 98, 100, 102].forEach((n, i) => {
    put(m, 0.12 + i * 0.07, glock(n, 1), 0.08, -0.7 + i * 0.2, 0.45);
  });
  bannerShimmer(m, [74, 78, 81, 86, 90, 93]);
  for (const [at, pan, g] of [
    [0.6, 0, 0.1],
    [1.2, -0.55, 0.08],
    [1.2, 0.55, 0.08],
    [3.8, -0.3, 0.09],
    [3.8, 0.3, 0.09],
  ] as const) {
    put(m, at, biquad(crackle(2, 240), "hp", 2500), g, pan, 0.2);
  }
  for (let i = 0; i < 12; i++) {
    const at = 0.4 + i * 0.4 + 0.06 + CLIMB;
    const pan = ((i * 0.618) % 1) * 1.4 - 0.7;
    if (i % 4 === 3) put(m, at, biquad(bang(1.1), "lp", 800), 0.34, pan, 0.6);
    else put(m, at, biquad(bang(0.6), "lp", 1400), 0.14, pan, 0.5);
  }
  for (let i = 0; i < 3; i++) {
    put(
      m,
      4.9 + i * 0.1 + 0.95,
      biquad(bang(1.15), "lp", 750),
      0.32,
      [-0.5, 0.5, 0][i] as number,
      0.6,
    );
  }
  return m;
}

function holi() {
  const m = mix();
  const e = 0.1875;
  for (let i = 0; i < 35; i++) {
    const t = 0.25 + i * e;
    const s = i % 8;
    if (s === 0 || s === 3 || s === 6) put(m, t, dagga(), 0.55, -0.1, 0.12);
    if (s === 2 || s === 4 || s === 5 || s === 7 || (s === 6 && i > 30)) {
      put(m, t, tilli(), s === 4 ? 0.3 : 0.22, 0.15, 0.1);
    }
  }
  put(m, 0.25 + 35 * e, dagga(), 0.6, 0, 0.3);
  const tuneNotes = [
    [79, 1],
    [81, 1],
    [84, 2],
    [81, 1],
    [79, 1],
    [76, 2],
    [79, 1],
    [81, 1],
    [84, 1],
    [86, 1],
    [88, 3],
    [0, 1],
    [86, 1],
    [84, 1],
    [81, 1],
    [79, 1],
    [81, 2],
    [76, 2],
    [79, 1],
    [76, 1],
    [74, 2],
    [72, 4],
  ] as const;
  tune(tuneNotes, 0.25 + 2 * e, e, (n, t, len, i) => {
    put(m, t, flute(n, len, i % 5 === 0 ? -1 : 0), 0.22, -0.05, 0.3);
  });
  bannerShimmer(m, [84, 88, 91, 96, 100]);
  for (let i = 0; i < 18; i++) {
    const at = 0.15 + i * 0.3 + 0.05;
    const pan = ((i * 0.618) % 1) * 1.6 - 0.8;
    put(m, at, whoosh(0.45, 500, 1800), 0.14, pan, 0.2);
    put(m, at, drum(140, 60, 0.06, 0.5, 900), 0.16, pan, 0.15);
  }
  cannonPop(m, 0.7, -0.8, true);
  cannonPop(m, 0.75, 0.8, true);
  cannonPop(m, 3.3, -0.8, true);
  cannonPop(m, 3.35, 0.8, true);
  for (let i = 0; i < 10; i++)
    put(m, rr(5.0, 6.6), glock(rr(88, 100) | 0, 0.7), 0.05, rr(-0.8, 0.8), 0.5);
  return m;
}

function eid() {
  const m = mix();
  const H = [62, 63, 66, 67, 69, 70, 72, 74, 75, 78, 79, 81];
  H.forEach((n, i) => {
    put(
      m,
      0.15 + i * 0.045,
      pluck(n + 12, 1.6, { bright: 1.4, sustain: 1.2 }),
      0.14,
      -0.6 + i * 0.11,
      0.5,
    );
  });
  const phrase = [
    [62, 1],
    [63, 1],
    [66, 2],
    [67, 1],
    [69, 2],
    [70, 1],
    [69, 1],
    [67, 1],
    [66, 2],
    [63, 1],
    [66, 1],
    [67, 1],
    [69, 3],
    [67, 1],
    [66, 1],
    [63, 1],
    [62, 4],
  ] as const;
  const beat = 0.22;
  tune(phrase, 0.95, beat, (n, t, len) => {
    const strikes = len >= 3 * beat ? Math.floor(len / 0.09) : 1;
    for (let s = 0; s < strikes; s++) {
      const g = strikes > 1 ? 0.55 + 0.45 * (s % 2) : 1;
      put(
        m,
        t + s * 0.09,
        pluck(n, len + 0.9, { bright: 1.5, sustain: 0.7, count: 10 }),
        0.34 * g,
        0.05,
        0.25,
      );
    }
  });
  put(m, 0.9, pad([50, 57, 62], 6.1), 0.35, 0, 0.3);
  for (let bar = 0; bar < 3; bar++) {
    const t = 0.95 + bar * 8 * beat;
    for (const [s, kind] of [
      [0, 1],
      [1, 0],
      [3, 0],
      [4, 1],
      [6, 0],
    ] as const) {
      put(
        m,
        t + s * beat,
        kind ? dum() : tek(),
        kind ? 0.5 : 0.18,
        kind ? -0.1 : 0.25,
        0.15,
      );
    }
  }
  put(m, 0.95 + 3 * 8 * beat, dum(), 0.55, 0, 0.3);
  bannerShimmer(m, [74, 78, 81, 86, 90]);
  for (let i = 0; i < 18; i++) {
    put(
      m,
      rr(0.6, 6.4),
      glock((H[rr(4, 12) | 0] as number) + 24, 0.9),
      0.06,
      rr(-0.9, 0.9),
      0.6,
    );
  }
  for (let i = 0; i < 9; i++) {
    const at = 0.5 + i * 0.55 + 0.06 + CLIMB;
    const pan = ((i * 0.618) % 1) * 1.4 - 0.7;
    const big = i % 3 === 2;
    put(
      m,
      at,
      biquad(bang(big ? 1 : 0.6), "lp", big ? 900 : 1500),
      big ? 0.26 : 0.1,
      pan,
      0.6,
    );
  }
  return m;
}

const TRACKS = { christmas, new_year: newYear, diwali, holi, eid } as const;

async function peak(file: string) {
  const out =
    await $`ffmpeg -hide_banner -nostats -i ${file} -af ebur128=peak=true -f null -`
      .quiet()
      .nothrow();
  const m = /Peak:\s+(-?[\d.]+) dBFS/.exec(out.stderr.toString());
  return m?.[1] ? Number(m[1]) : -99;
}

const tmp = join(import.meta.dir, ".festive-sounds");
mkdirSync(tmp, { recursive: true });
const only = process.argv.slice(2);
for (const id of only) {
  if (!(id in TRACKS))
    throw new Error(`no track "${id}" (${Object.keys(TRACKS).join(", ")})`);
}
for (const [id, make] of Object.entries(TRACKS)) {
  if (only.length && !only.includes(id)) continue;
  seed = 7 + id.length * 131;
  const { l, r } = master(make());
  const w = join(tmp, `${id}.wav`);
  writeFileSync(w, wav(l, r));
  const app = join(IOS, `festive_${id}.m4a`);
  const web = join(WEB, `festive-${id.replace("_", "-")}.mp3`);
  for (let trim = 0; ;) {
    await $`ffmpeg -y -loglevel error -i ${w} -af volume=${trim}dB,lowpass=f=15000 -c:a aac -b:a 112k -movflags +faststart ${app}`;
    const over = (await peak(app)) + 1;
    if (over <= 0 || trim < -6) break;
    trim -= over + 0.2;
  }
  for (let scale = 1; ;) {
    await $`lame --quiet -b 128 --lowpass 15 --scale ${scale} ${w} ${web}`;
    const over = (await peak(web)) + 1;
    if (over <= 0 || scale < 0.5) break;
    scale *= 10 ** (-(over + 0.2) / 20);
  }
  await $`cp ${app} ${join(ANDROID, `festive_${id}.m4a`)}`;
  process.stdout.write(`${id} ok\n`);
}
rmSync(tmp, { recursive: true, force: true });
