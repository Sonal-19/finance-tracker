/**
 * What each festival show schedules (engine.ts runs it). Every piece is
 * added at the start with a negative age, so the whole show is laid out up
 * front. The iPhone (FestivalKit.swift) and Android (FestivalKit.kt) keep the
 * same programmes, timings and colours; the colours are the illustration's
 * own, not theme tokens, like the Christmas scene's.
 */
import type { FestivalTheme } from "$/lib/utils/festivals";

import { type Banner, type Particle, pick, rand } from "./draw";

/** When the sky starts to clear; the last pieces fade by SHOW + 1. */
export const SHOW = 6.6;

export type Stage = {
  width: number;
  height: number;
  /** Scale with the screen so a piece reads the same everywhere. */
  unit: number;
  add(p: Partial<Particle> & Pick<Particle, "kind" | "x" | "y">): void;
};

export type Look = {
  /** A night sky dimmed over the app (top, bottom), or none. */
  sky?: [string, string];
  banner: Banner;
  programme(s: Stage): void;
};

const GOLD = ["#fff3b0", "#ffd166", "#f4a259"];
const CONFETTI = [
  "#ffd166",
  "#ff4d6d",
  "#4cc9f0",
  "#c77dff",
  "#80ed99",
  "#ff9f1c",
];
const HOLI = ["#ff2e93", "#ffd400", "#00c853", "#2979ff", "#aa00ff", "#ff6d00"];

/** A rocket from below the bottom edge to a point in the sky. */
function rocket(s: Stage, delay: number, shells: string[][], big = false) {
  const { width: w, height: h } = s;
  const x = rand(w * 0.1, w * 0.9);
  const tx = x + rand(-0.08, 0.08) * w;
  const ty = rand(h * 0.08, h * (big ? 0.3 : 0.45));
  const y = h + 10;
  const ttl = Math.min(1.1, Math.max(0.6, (y - ty) / 750));
  s.add({
    kind: "rocket",
    x,
    y,
    vx: (tx - x) / ttl,
    vy: (ty - y) / ttl,
    ttl,
    size: 2.2 * s.unit,
    color: "#fff1c1",
    age: -delay,
    colors: pick(shells),
    big: big ? 1.4 : 1,
  });
}

/** Paper strips (or powder) fired up and inwards from a bottom corner. */
function cannon(
  s: Stage,
  fromLeft: boolean,
  count: number,
  delay: number,
  colors: string[],
  powder = false,
) {
  const u = s.unit;
  for (let i = 0; i < count; i++) {
    const a = -Math.PI / 2 + (fromLeft ? 1 : -1) * rand(0.12, 0.6);
    const v =
      rand(520, 900) * u * Math.min(1.3, s.height / 700) * (powder ? 0.8 : 1);
    s.add({
      kind: powder ? "spark" : "confetti",
      x: fromLeft ? -5 : s.width + 5,
      y: s.height + 5,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v,
      ttl: powder ? rand(1.4, 2) : rand(2.2, 3),
      size: powder ? rand(2.5, 4.5) * u : rand(6, 10) * u,
      color: pick(colors),
      drag: powder ? 0.3 : 0.25,
      gravity: (powder ? 380 : 420) * u,
      rot: rand(0, 6.3),
      vr: rand(-12, 12),
      age: -delay - rand(0, 0.15),
    });
  }
}

function newYear(year: number): Look {
  const shells = [
    ["#ffd166", "#ff9f1c", "#ffffff"],
    ["#ff4d6d", "#ffd6e0", "#ffd166"],
    ["#4cc9f0", "#caf0f8", "#ffffff"],
    ["#c77dff", "#ff4d6d", "#ffd166"],
    ["#80ed99", "#4cc9f0", "#ffffff"],
  ];
  return {
    sky: ["rgba(6, 8, 30, 0.9)", "rgba(32, 14, 58, 0.78)"],
    banner: {
      small: "Happy New Year",
      big: String(year),
      smallColor: "#fff7e0",
      fill: GOLD,
      glow: "rgba(255, 190, 70, 0.75)",
    },
    programme(s) {
      for (let i = 0; i < 16; i++)
        rocket(s, 0.25 + i * 0.32 + rand(0, 0.12), shells, i % 4 === 3);
      for (let i = 0; i < 4; i++) rocket(s, 4.9 + i * 0.08, shells, true);
      cannon(s, true, 55, 0.9, CONFETTI);
      cannon(s, false, 55, 0.95, CONFETTI);
      cannon(s, true, 35, 3.6, CONFETTI);
      cannon(s, false, 35, 3.65, CONFETTI);
    },
  };
}

const diwali: Look = {
  sky: ["rgba(24, 8, 2, 0.9)", "rgba(70, 22, 6, 0.8)"],
  banner: {
    small: "Happy",
    big: "Diwali",
    smallColor: "#fff1d6",
    fill: GOLD,
    glow: "rgba(255, 150, 40, 0.8)",
  },
  programme(s) {
    const shells = [
      ["#ffb300", "#ff7a00", "#fff3c4"],
      ["#e11d48", "#ffb300", "#ffffff"],
      ["#d946ef", "#ff7a00", "#ffd166"],
      ["#ffd166", "#ffffff", "#ff9f1c"],
    ];
    const ground = s.height * 0.86;
    // A row of diyas along the bottom, lit one after another.
    const n = Math.min(14, Math.max(5, Math.round(s.width / 64)));
    for (let i = 0; i < n; i++)
      s.add({
        kind: "diya",
        x: ((i + 0.5) * s.width) / n,
        y: ground,
        size: 12 * s.unit,
        ttl: SHOW + 0.6,
        age: -0.1 - i * 0.07,
        rot: rand(0, 6),
      });
    // Flower pots (anar): fountains of sparks between them.
    const pots: [number, number][] = [
      [0.5, 0.6],
      [0.22, 1.2],
      [0.78, 1.2],
      [0.36, 3.8],
      [0.64, 3.8],
    ];
    for (const [fx, at] of pots)
      s.add({
        kind: "fountain",
        x: s.width * fx,
        y: ground - 6 * s.unit,
        ttl: 2,
        age: -at,
        colors: ["#ffd166", "#fff3c4", "#ff9f1c", "#ffffff"],
      });
    for (let i = 0; i < 12; i++)
      rocket(s, 0.4 + i * 0.4 + rand(0, 0.12), shells, i % 4 === 3);
    for (let i = 0; i < 3; i++) rocket(s, 4.9 + i * 0.1, shells, true);
  },
};

const holi: Look = {
  banner: {
    small: "Happy",
    big: "Holi",
    smallColor: "#ff2e93",
    fill: ["#ff2e93", "#ff9f1c", "#ffd400", "#00c853", "#2979ff", "#aa00ff"],
    across: true,
    glow: "rgba(255, 255, 255, 0.95)",
  },
  programme(s) {
    const u = s.unit;
    // Clouds of gulal bursting all over the screen.
    for (let i = 0; i < 18; i++) {
      const x = rand(s.width * 0.05, s.width * 0.95);
      const y = rand(s.height * 0.08, s.height * 0.92);
      const color = pick(HOLI);
      const delay = 0.15 + i * 0.3 + rand(0, 0.1);
      s.add({
        kind: "puff",
        x,
        y,
        size: rand(80, 140) * u,
        color,
        ttl: rand(1.4, 1.9),
        age: -delay,
      });
      for (let j = 0; j < 22; j++) {
        const a = Math.random() * Math.PI * 2;
        const v = rand(150, 380) * u;
        s.add({
          kind: "spark",
          x,
          y,
          vx: Math.cos(a) * v,
          vy: Math.sin(a) * v,
          ttl: rand(0.6, 1.1),
          size: rand(2, 4) * u,
          color,
          drag: 0.05,
          gravity: 220 * u,
          age: -delay,
        });
      }
    }
    // Handfuls of powder thrown up from both corners.
    cannon(s, true, 60, 0.7, HOLI, true);
    cannon(s, false, 60, 0.75, HOLI, true);
    cannon(s, true, 45, 3.3, HOLI, true);
    cannon(s, false, 45, 3.35, HOLI, true);
  },
};

const eid: Look = {
  sky: ["rgba(2, 16, 30, 0.9)", "rgba(6, 46, 46, 0.8)"],
  banner: {
    small: "Eid",
    big: "Mubarak",
    smallColor: "#fff6d5",
    fill: GOLD,
    glow: "rgba(245, 197, 66, 0.75)",
  },
  programme(s) {
    const shells = [
      ["#d4a017", "#f5c542", "#fff6d5"],
      ["#16a34a", "#f5c542", "#ffffff"],
      ["#0f766e", "#d4a017", "#f5c542"],
    ];
    s.add({
      kind: "moon",
      x: s.width * 0.74,
      y: s.height * 0.16,
      size: Math.min(64, s.width * 0.15),
      ttl: SHOW + 0.6,
      age: -0.2,
    });
    // Stars twinkling in and out across the sky.
    for (let i = 0; i < 45; i++)
      s.add({
        kind: "star",
        x: rand(0, s.width),
        y: rand(s.height * 0.03, s.height * 0.62),
        size: rand(1.5, 4) * s.unit,
        ttl: rand(1.5, 3.5),
        age: -rand(0, SHOW - 1.5),
        color: pick(["#fff6d5", "#f5c542", "#ffffff"]),
        rot: rand(0, Math.PI),
        big: rand(0, 6),
      });
    for (let i = 0; i < 9; i++)
      rocket(s, 0.5 + i * 0.55 + rand(0, 0.12), shells, i % 3 === 2);
  },
};

export function lookFor(theme: FestivalTheme, year: number): Look {
  switch (theme) {
    case "diwali":
      return diwali;
    case "holi":
      return holi;
    case "eid":
      return eid;
    default:
      return newYear(year);
  }
}
