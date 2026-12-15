/**
 * The parts of Santa's team (santa.ts): one row per solid, in its group's
 * coordinates. The calls between the ROWS markers, and the colours, are
 * copied into the iPhone's SantaKit.swift and Android's SantaKit.kt by
 * `bun scripts/santa-table.ts` (in apps/mobile): change them here, then
 * run it.
 *
 * P(group, solid, finish, colour, size x, y, z, position x, y, z,
 *   rotation x, y, z); ROD(group, finish, colour, radius, from, to).
 * Solids. ELL: radii, centred. CYL: radius x, height, radius z, centred.
 * CONE: base radius x, height, radius z, base at y 0. TOR: ring radius x,
 * tube radius, ring radius z, lying flat. BOX: sizes, centred.
 */

export const ELL = 0;
export const CYL = 1;
export const CONE = 2;
export const TOR = 3;
export const BOX = 4;

export const CLOTH = 0;
export const FUR = 1;
export const SKIN = 2;
export const GLOSS = 3;
export const METAL = 4;

// COLOURS
const S_RED = 0xb3121f;
const S_FUR = 0xf7f4ee;
const S_SKIN = 0xf0c09a;
const S_NOSE = 0xe99a86;
const S_CHEEK = 0xe48a78;
const S_EYE = 0x2b1d14;
const S_BLACK = 0x1d1d1f;
const S_GOLD = 0xe0b040;
const S_GLOVE = 0xf2f2f2;
const S_SLEIGH = 0x9e1020;
const S_SACK = 0x7a5232;
const S_GREEN = 0x1b7f3b;
const S_BLUE = 0x1f4fbf;
const S_REIN = 0x5a1a12;
const S_DEER = 0x8a5a33;
const S_LIGHT = 0xd8b48a;
const S_DARK = 0x3b2616;
const S_ANTLER = 0x6b4a2b;
// END COLOURS

export type Part = {
  g: number;
  kind: number;
  fin: number;
  color: number;
  sx: number;
  sy: number;
  sz: number;
  x: number;
  y: number;
  z: number;
  rx: number;
  ry: number;
  rz: number;
};

/** Every part of the team, in group coordinates. */
export function santaParts(): Part[] {
  const parts: Part[] = [];
  const P = (
    g: number,
    kind: number,
    fin: number,
    color: number,
    sx: number,
    sy: number,
    sz: number,
    x: number,
    y: number,
    z: number,
    rx: number,
    ry: number,
    rz: number,
  ) => {
    parts.push({ g, kind, fin, color, sx, sy, sz, x, y, z, rx, ry, rz });
  };
  /** A rod of radius r from a to b. */
  const ROD = (
    g: number,
    fin: number,
    color: number,
    r: number,
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number,
  ) => {
    const dx = bx - ax;
    const dy = by - ay;
    const dz = bz - az;
    const l = Math.sqrt(dx * dx + dy * dy + dz * dz);
    P(
      g,
      CYL,
      fin,
      color,
      r,
      l,
      r,
      (ax + bx) / 2,
      (ay + by) / 2,
      (az + bz) / 2,
      0,
      Math.atan2(dz, -dx),
      Math.acos(dy / l),
    );
  };
  // ROWS:SANTA
  // The sleigh.
  P(0, BOX, GLOSS, S_SLEIGH, 2.1, 0.75, 1.15, 0.0, 0.12, 0.0, 0.0, 0.0, 0.0);
  P(0, BOX, GLOSS, S_SLEIGH, 0.28, 1.0, 1.15, -0.98, 0.6, 0.0, 0.0, 0.0, 0.12);
  P(0, BOX, GLOSS, S_SLEIGH, 0.14, 0.95, 1.15, 1.1, 0.28, 0.0, 0.0, 0.0, -0.3);
  P(0, TOR, METAL, S_GOLD, 0.2, 0.07, 0.2, 1.32, 0.62, 0.0, 1.5708, 0.0, 0.0);
  P(0, BOX, METAL, S_GOLD, 2.1, 0.07, 0.05, 0.0, 0.5, 0.59, 0.0, 0.0, 0.0);
  P(0, BOX, METAL, S_GOLD, 2.1, 0.07, 0.05, 0.0, 0.5, -0.59, 0.0, 0.0, 0.0);
  P(0, BOX, METAL, S_GOLD, 2.1, 0.06, 0.05, 0.0, -0.24, 0.59, 0.0, 0.0, 0.0);
  P(0, BOX, METAL, S_GOLD, 2.1, 0.06, 0.05, 0.0, -0.24, -0.59, 0.0, 0.0, 0.0);
  P(
    0,
    TOR,
    METAL,
    S_GOLD,
    0.16,
    0.035,
    0.16,
    0.05,
    0.13,
    0.59,
    1.5708,
    0.0,
    0.0,
  );
  P(
    0,
    TOR,
    METAL,
    S_GOLD,
    0.16,
    0.035,
    0.16,
    0.05,
    0.13,
    -0.59,
    1.5708,
    0.0,
    0.0,
  );
  ROD(0, METAL, S_GOLD, 0.055, -1.2, -0.62, 0.45, 1.4, -0.62, 0.45);
  ROD(0, METAL, S_GOLD, 0.055, -1.2, -0.62, -0.45, 1.4, -0.62, -0.45);
  P(
    0,
    TOR,
    METAL,
    S_GOLD,
    0.22,
    0.055,
    0.22,
    1.4,
    -0.4,
    0.45,
    1.5708,
    0.0,
    0.0,
  );
  P(
    0,
    TOR,
    METAL,
    S_GOLD,
    0.22,
    0.055,
    0.22,
    1.4,
    -0.4,
    -0.45,
    1.5708,
    0.0,
    0.0,
  );
  ROD(0, METAL, S_GOLD, 0.04, -0.6, -0.62, 0.45, -0.6, -0.24, 0.45);
  ROD(0, METAL, S_GOLD, 0.04, 0.6, -0.62, 0.45, 0.6, -0.24, 0.45);
  ROD(0, METAL, S_GOLD, 0.04, -0.6, -0.62, -0.45, -0.6, -0.24, -0.45);
  ROD(0, METAL, S_GOLD, 0.04, 0.6, -0.62, -0.45, 0.6, -0.24, -0.45);
  // The sack of presents behind Santa.
  P(0, ELL, CLOTH, S_SACK, 0.45, 0.5, 0.45, -0.85, 1.05, 0.0, 0.0, 0.0, 0.2);
  P(0, ELL, CLOTH, S_SACK, 0.16, 0.14, 0.16, -0.95, 1.55, 0.0, 0.0, 0.0, 0.2);
  P(0, BOX, GLOSS, S_GREEN, 0.36, 0.36, 0.36, -0.62, 1.42, 0.22, 0.2, 0.5, 0.1);
  P(0, BOX, GLOSS, S_BLUE, 0.3, 0.3, 0.3, -0.75, 1.48, -0.25, -0.2, 0.3, -0.15);
  // Reins to the reindeer.
  ROD(0, CLOTH, S_REIN, 0.025, 1.15, 0.45, 0.3, 3.25, 0.6, 0.2);
  ROD(0, CLOTH, S_REIN, 0.025, 1.15, 0.45, -0.3, 3.25, 0.6, -0.2);
  ROD(0, CLOTH, S_REIN, 0.025, 3.4, 0.35, 0.3, 5.25, 0.8, 0.2);
  ROD(0, CLOTH, S_REIN, 0.025, 3.4, 0.35, -0.3, 5.25, 0.8, -0.2);
  // Santa.
  P(1, ELL, CLOTH, S_RED, 0.62, 0.72, 0.55, 0.0, 0.75, 0.0, 0.0, 0.0, 0.0);
  P(1, CYL, GLOSS, S_BLACK, 0.61, 0.13, 0.545, 0.0, 0.55, 0.0, 0.0, 0.0, 0.0);
  P(1, BOX, METAL, S_GOLD, 0.22, 0.17, 0.05, 0.0, 0.55, 0.55, 0.0, 0.0, 0.0);
  P(1, BOX, GLOSS, S_BLACK, 0.12, 0.08, 0.02, 0.0, 0.55, 0.58, 0.0, 0.0, 0.0);
  P(1, ELL, CLOTH, S_RED, 0.3, 0.22, 0.3, -0.42, 1.12, 0.0, 0.0, 0.0, 0.4);
  P(1, ELL, CLOTH, S_RED, 0.3, 0.22, 0.3, 0.42, 1.12, 0.0, 0.0, 0.0, -0.4);
  P(
    1,
    ELL,
    CLOTH,
    S_RED,
    0.16,
    0.38,
    0.17,
    -0.62,
    0.82,
    0.12,
    -0.35,
    0.0,
    -0.25,
  );
  P(
    1,
    TOR,
    FUR,
    S_FUR,
    0.15,
    0.065,
    0.15,
    -0.71,
    0.49,
    0.24,
    -0.35,
    0.0,
    -0.25,
  );
  P(1, ELL, CLOTH, S_GLOVE, 0.13, 0.15, 0.12, -0.73, 0.38, 0.28, 0.0, 0.0, 0.0);
  P(1, ELL, FUR, S_FUR, 0.31, 0.26, 0.27, 0.0, 1.6, -0.06, 0.0, 0.0, 0.0);
  P(1, ELL, SKIN, S_SKIN, 0.29, 0.31, 0.28, 0.0, 1.63, 0.03, 0.0, 0.0, 0.0);
  P(1, ELL, FUR, S_FUR, 0.36, 0.36, 0.27, 0.0, 1.3, 0.12, 0.0, 0.0, 0.0);
  P(1, ELL, FUR, S_FUR, 0.24, 0.28, 0.19, 0.0, 1.05, 0.2, 0.25, 0.0, 0.0);
  P(1, ELL, FUR, S_FUR, 0.16, 0.065, 0.08, -0.11, 1.535, 0.29, 0.0, 0.0, 0.35);
  P(1, ELL, FUR, S_FUR, 0.16, 0.065, 0.08, 0.11, 1.535, 0.29, 0.0, 0.0, -0.35);
  P(1, ELL, SKIN, S_NOSE, 0.07, 0.065, 0.07, 0.0, 1.6, 0.31, 0.0, 0.0, 0.0);
  P(1, ELL, SKIN, S_CHEEK, 0.08, 0.06, 0.05, -0.15, 1.6, 0.25, 0.0, 0.0, 0.0);
  P(1, ELL, SKIN, S_CHEEK, 0.08, 0.06, 0.05, 0.15, 1.6, 0.25, 0.0, 0.0, 0.0);
  P(1, ELL, GLOSS, S_EYE, 0.035, 0.04, 0.03, -0.1, 1.69, 0.28, 0.0, 0.0, 0.0);
  P(1, ELL, GLOSS, S_EYE, 0.035, 0.04, 0.03, 0.1, 1.69, 0.28, 0.0, 0.0, 0.0);
  P(1, ELL, FUR, S_FUR, 0.09, 0.03, 0.04, -0.11, 1.775, 0.27, 0.0, 0.0, 0.2);
  P(1, ELL, FUR, S_FUR, 0.09, 0.03, 0.04, 0.11, 1.775, 0.27, 0.0, 0.0, -0.2);
  P(1, TOR, FUR, S_FUR, 0.29, 0.085, 0.29, 0.0, 1.84, -0.02, -0.18, 0.0, 0.0);
  P(1, CONE, CLOTH, S_RED, 0.28, 0.62, 0.28, 0.0, 1.86, -0.04, -0.75, 0.6, 0.0);
  P(1, ELL, FUR, S_FUR, 0.1, 0.1, 0.1, -0.25, 2.29, -0.39, 0.0, 0.0, 0.0);
  // His waving arm, from the shoulder, pointing up.
  P(2, ELL, CLOTH, S_RED, 0.16, 0.36, 0.16, 0.0, 0.3, 0.0, 0.0, 0.0, 0.0);
  P(2, TOR, FUR, S_FUR, 0.15, 0.065, 0.15, 0.0, 0.64, 0.0, 0.0, 0.0, 0.0);
  P(2, ELL, CLOTH, S_GLOVE, 0.13, 0.16, 0.11, 0.0, 0.8, 0.0, 0.0, 0.0, 0.0);
  P(2, ELL, CLOTH, S_GLOVE, 0.05, 0.08, 0.05, -0.1, 0.78, 0.03, 0.0, 0.0, 0.5);
  // END ROWS
  for (const g of [3, 4]) {
    // ROWS:DEER (a reindeer in group g, facing +x, flying with legs out)
    P(g, ELL, CLOTH, S_DEER, 0.72, 0.36, 0.32, 0.0, 0.0, 0.0, 0.0, 0.0, 0.05);
    P(
      g,
      ELL,
      CLOTH,
      S_LIGHT,
      0.55,
      0.22,
      0.27,
      0.05,
      -0.13,
      0.0,
      0.0,
      0.0,
      0.05,
    );
    P(g, ELL, CLOTH, S_DEER, 0.2, 0.42, 0.19, 0.58, 0.3, 0.0, 0.0, 0.0, -0.55);
    P(g, ELL, CLOTH, S_DEER, 0.3, 0.17, 0.16, 0.9, 0.68, 0.0, 0.0, 0.0, -0.25);
    P(
      g,
      ELL,
      CLOTH,
      S_LIGHT,
      0.15,
      0.12,
      0.13,
      1.12,
      0.6,
      0.0,
      0.0,
      0.0,
      -0.25,
    );
    P(
      g,
      ELL,
      GLOSS,
      S_DARK,
      0.06,
      0.055,
      0.065,
      1.25,
      0.58,
      0.0,
      0.0,
      0.0,
      0.0,
    );
    P(
      g,
      ELL,
      GLOSS,
      S_DARK,
      0.035,
      0.04,
      0.03,
      0.96,
      0.75,
      0.13,
      0.0,
      0.0,
      0.0,
    );
    P(
      g,
      ELL,
      GLOSS,
      S_DARK,
      0.035,
      0.04,
      0.03,
      0.96,
      0.75,
      -0.13,
      0.0,
      0.0,
      0.0,
    );
    P(
      g,
      ELL,
      CLOTH,
      S_DEER,
      0.11,
      0.045,
      0.05,
      0.78,
      0.82,
      0.15,
      0.5,
      0.0,
      0.4,
    );
    P(
      g,
      ELL,
      CLOTH,
      S_DEER,
      0.11,
      0.045,
      0.05,
      0.78,
      0.82,
      -0.15,
      -0.5,
      0.0,
      0.4,
    );
    ROD(g, CLOTH, S_ANTLER, 0.03, 0.82, 0.82, 0.08, 0.7, 1.25, 0.25);
    ROD(g, CLOTH, S_ANTLER, 0.025, 0.76, 1.04, 0.17, 0.92, 1.22, 0.2);
    ROD(g, CLOTH, S_ANTLER, 0.022, 0.73, 1.15, 0.21, 0.6, 1.32, 0.27);
    ROD(g, CLOTH, S_ANTLER, 0.022, 0.7, 1.25, 0.25, 0.82, 1.4, 0.3);
    ROD(g, CLOTH, S_ANTLER, 0.03, 0.82, 0.82, -0.08, 0.7, 1.25, -0.25);
    ROD(g, CLOTH, S_ANTLER, 0.025, 0.76, 1.04, -0.17, 0.92, 1.22, -0.2);
    ROD(g, CLOTH, S_ANTLER, 0.022, 0.73, 1.15, -0.21, 0.6, 1.32, -0.27);
    ROD(g, CLOTH, S_ANTLER, 0.022, 0.7, 1.25, -0.25, 0.82, 1.4, -0.3);
    ROD(g, CLOTH, S_DEER, 0.07, 0.45, -0.18, 0.15, 0.72, -0.5, 0.15);
    ROD(g, CLOTH, S_DEER, 0.055, 0.72, -0.5, 0.15, 1.0, -0.42, 0.15);
    ROD(g, CLOTH, S_DEER, 0.07, 0.45, -0.18, -0.15, 0.72, -0.5, -0.15);
    ROD(g, CLOTH, S_DEER, 0.055, 0.72, -0.5, -0.15, 1.0, -0.42, -0.15);
    ROD(g, CLOTH, S_DEER, 0.075, -0.45, -0.18, 0.15, -0.8, -0.45, 0.15);
    ROD(g, CLOTH, S_DEER, 0.055, -0.8, -0.45, 0.15, -1.15, -0.4, 0.15);
    ROD(g, CLOTH, S_DEER, 0.075, -0.45, -0.18, -0.15, -0.8, -0.45, -0.15);
    ROD(g, CLOTH, S_DEER, 0.055, -0.8, -0.45, -0.15, -1.15, -0.4, -0.15);
    P(
      g,
      ELL,
      GLOSS,
      S_DARK,
      0.07,
      0.06,
      0.07,
      1.02,
      -0.42,
      0.15,
      0.0,
      0.0,
      0.0,
    );
    P(
      g,
      ELL,
      GLOSS,
      S_DARK,
      0.07,
      0.06,
      0.07,
      1.02,
      -0.42,
      -0.15,
      0.0,
      0.0,
      0.0,
    );
    P(
      g,
      ELL,
      GLOSS,
      S_DARK,
      0.07,
      0.06,
      0.07,
      -1.17,
      -0.4,
      0.15,
      0.0,
      0.0,
      0.0,
    );
    P(
      g,
      ELL,
      GLOSS,
      S_DARK,
      0.07,
      0.06,
      0.07,
      -1.17,
      -0.4,
      -0.15,
      0.0,
      0.0,
      0.0,
    );
    P(g, ELL, FUR, S_FUR, 0.09, 0.12, 0.08, -0.74, 0.18, 0.0, 0.0, 0.0, 0.6);
    P(
      g,
      TOR,
      CLOTH,
      S_SLEIGH,
      0.2,
      0.05,
      0.19,
      0.52,
      0.22,
      0.0,
      0.0,
      0.0,
      -0.55,
    );
    P(g, ELL, METAL, S_GOLD, 0.06, 0.06, 0.06, 0.71, 0.1, 0.0, 0.0, 0.0, 0.0);
    P(
      g,
      TOR,
      CLOTH,
      S_SLEIGH,
      0.345,
      0.045,
      0.31,
      0.25,
      0.0,
      0.0,
      0.0,
      0.0,
      1.5708,
    );
    P(g, ELL, METAL, S_GOLD, 0.05, 0.05, 0.05, 0.25, 0.15, 0.3, 0.0, 0.0, 0.0);
    P(g, ELL, METAL, S_GOLD, 0.05, 0.05, 0.05, 0.25, -0.15, 0.3, 0.0, 0.0, 0.0);
    // END ROWS
  }
  return parts;
}
