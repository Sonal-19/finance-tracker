// Receipt crop geometry, shared by the web (canvas) and the iPhone app (Core
// Image): corners as fractions of the photo, the box around the words, the
// projective map between a crop and the photo. Pure, React Native-safe.

/** A normalised point on the image, 0–1. */
export type Pt = [number, number];
/** Corners, clockwise from top-left. */
export type Quad = [Pt, Pt, Pt, Pt];
/** Word boxes as the scan returns them: [left, top, right, bottom], 0–1. */
export type CropWord = { b: number[] };

export const FULL: Quad = [
  [0, 0],
  [1, 0],
  [1, 1],
  [0, 1],
];

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

/** Shoelace area of a quad in pixels. */
export function area(q: Pt[], w = 1, h = 1) {
  let s = 0;
  for (let i = 0; i < q.length; i++) {
    const [x1, y1] = q[i]!;
    const [x2, y2] = q[(i + 1) % q.length]!;
    s += x1 * w * y2 * h - x2 * w * y1 * h;
  }
  return Math.abs(s) / 2;
}

/** Share of the image the quad covers. */
export const coverage = (q: Quad) => area(q);

/** Puts any four points in clockwise-from-top-left order. */
export function orderQuad(pts: Pt[]): Quad {
  const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length;
  const cy = pts.reduce((a, p) => a + p[1], 0) / pts.length;
  const sorted = [...pts].sort(
    (a, b) =>
      Math.atan2(a[1] - cy, a[0] - cx) - Math.atan2(b[1] - cy, b[0] - cx),
  );
  // atan2 order (y down) is clockwise on screen; start at the top-left one.
  let start = 0;
  for (let i = 1; i < 4; i++)
    if (sorted[i]![0] + sorted[i]![1] < sorted[start]![0] + sorted[start]![1])
      start = i;
  return [0, 1, 2, 3].map((k) => sorted[(start + k) % 4]!) as Quad;
}

/** Whether the four corners make a convex, non-crossing shape. */
export function isConvex(q: Quad) {
  let sign = 0;
  for (let i = 0; i < 4; i++) {
    const [ax, ay] = q[i]!;
    const [bx, by] = q[(i + 1) % 4]!;
    const [cx, cy] = q[(i + 2) % 4]!;
    const z = (bx - ax) * (cy - by) - (by - ay) * (cx - bx);
    if (Math.abs(z) < 1e-9) return false;
    const s = Math.sign(z);
    if (sign && s !== sign) return false;
    sign = s;
  }
  return true;
}

/** The quad after turning the image a quarter clockwise `turns` times. */
export function rotateQuad(q: Quad, turns: number): Quad {
  let pts: Pt[] = q;
  for (let k = 0; k < ((turns % 4) + 4) % 4; k++)
    pts = pts.map(([x, y]) => [1 - y, x] as Pt);
  return orderQuad(pts);
}

/** Undoes `turns` quarter turns on each point, keeping their order (so
 * corner i of a crop still matches corner i of its output). */
export function unrotatePoints(q: Quad, turns: number): Quad {
  let pts: Pt[] = q;
  for (let k = 0; k < ((turns % 4) + 4) % 4; k++)
    pts = pts.map(([x, y]) => [y, 1 - x] as Pt);
  return pts as Quad;
}

// ── From the words ─────────────────────────────────────────────────────────

function hull(points: Pt[]): Pt[] {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const cross = (o: Pt, a: Pt, b: Pt) =>
    (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower: Pt[] = [];
  for (const pt of p) {
    while (lower.length >= 2 && cross(lower.at(-2)!, lower.at(-1)!, pt) <= 0)
      lower.pop();
    lower.push(pt);
  }
  const upper: Pt[] = [];
  for (const pt of p.reverse()) {
    while (upper.length >= 2 && cross(upper.at(-2)!, upper.at(-1)!, pt) <= 0)
      upper.pop();
    upper.push(pt);
  }
  return [...lower.slice(0, -1), ...upper.slice(0, -1)];
}

/** A tilt beyond this is never a slanted bill (quarter turns are fixed by
 * the upright step, and the paper's own corners cover a photo at an angle). */
const MAX_TILT = (8 * Math.PI) / 180;
/** A tilted box is used only when it is this much tighter than an upright one. */
const TILT_GAIN = 0.85;

/**
 * The rectangle around every word, padded by `pad` of the shorter image
 * side. Null without words. Upright unless the text is clearly slanted a
 * little: the smallest box at any angle tilts a centred layout (a narrow
 * logo, wide amount, narrow footer: a diamond-shaped outline) for nothing.
 */
export function textQuad(
  words: CropWord[],
  width: number,
  height: number,
  pad = 0.03,
): Quad | null {
  const pts: Pt[] = [];
  for (const { b } of words) {
    const [l = 0, t = 0, r = 0, btm = 0] = b;
    pts.push(
      [l * width, t * height],
      [r * width, t * height],
      [r * width, btm * height],
      [l * width, btm * height],
    );
  }
  if (words.length < 3) return null;
  const h = hull(pts);
  if (h.length < 3) return null;

  const fit = (ux: number, uy: number) => {
    let minU = Number.POSITIVE_INFINITY;
    let maxU = Number.NEGATIVE_INFINITY;
    let minV = Number.POSITIVE_INFINITY;
    let maxV = Number.NEGATIVE_INFINITY;
    for (const [x, y] of h) {
      const u = x * ux + y * uy;
      const v = -x * uy + y * ux;
      minU = Math.min(minU, u);
      maxU = Math.max(maxU, u);
      minV = Math.min(minV, v);
      maxV = Math.max(maxV, v);
    }
    return {
      a: (maxU - minU) * (maxV - minV),
      ux,
      uy,
      box: [minU, maxU, minV, maxV],
    };
  };
  const upright = fit(1, 0);
  let best = upright;
  for (let i = 0; i < h.length; i++) {
    const [x1, y1] = h[i]!;
    const [x2, y2] = h[(i + 1) % h.length]!;
    const len = Math.hypot(x2 - x1, y2 - y1);
    if (!len) continue;
    const ux = (x2 - x1) / len;
    const uy = (y2 - y1) / len;
    // How far the edge is from the nearest horizontal or vertical.
    const turn = Math.abs(Math.atan2(uy, ux)) % (Math.PI / 2);
    if (Math.min(turn, Math.PI / 2 - turn) > MAX_TILT) continue;
    const f = fit(ux, uy);
    if (f.a < best.a) best = f;
  }
  if (best.a > upright.a * TILT_GAIN) best = upright;
  const p = Math.min(width, height) * pad;
  const [minU, maxU, minV, maxV] = best.box as [number, number, number, number];
  const { ux, uy } = best;
  const corner = (u: number, v: number): Pt => [
    clamp01((u * ux - v * uy) / width),
    clamp01((u * uy + v * ux) / height),
  ];
  return orderQuad([
    corner(minU - p, minV - p),
    corner(maxU + p, minV - p),
    corner(maxU + p, maxV + p),
    corner(minU - p, maxV + p),
  ]);
}

/** Whether every point of `inner` lies inside `outer` (with some slack). */
export function contains(outer: Quad, inner: Quad, slack = 0.02) {
  return inner.every(([px, py]) =>
    outer.every(([ax, ay], i) => {
      const [bx, by] = outer[(i + 1) % 4]!;
      const len = Math.hypot(bx - ax, by - ay) || 1;
      return ((bx - ax) * (py - ay) - (by - ay) * (px - ax)) / len >= -slack;
    }),
  );
}

/**
 * The projective map from the unit square onto four points (clockwise from
 * top-left), Heckbert's closed form: (u, v) ↦ ((a·u + b·v + c) / w,
 * (d·u + e·v + f) / w) with w = g·u + h·v + 1.
 */
export function squareToQuad(P: readonly (readonly number[])[]) {
  const [x0, y0] = P[0] as [number, number];
  const [x1, y1] = P[1] as [number, number];
  const [x2, y2] = P[2] as [number, number];
  const [x3, y3] = P[3] as [number, number];
  const dx1 = x1 - x2;
  const dx2 = x3 - x2;
  const dx3 = x0 - x1 + x2 - x3;
  const dy1 = y1 - y2;
  const dy2 = y3 - y2;
  const dy3 = y0 - y1 + y2 - y3;
  let g = 0;
  let h = 0;
  const den = dx1 * dy2 - dx2 * dy1;
  if ((Math.abs(dx3) > 1e-9 || Math.abs(dy3) > 1e-9) && Math.abs(den) > 1e-12) {
    g = (dx3 * dy2 - dx2 * dy3) / den;
    h = (dx1 * dy3 - dx3 * dy1) / den;
  }
  return {
    a: x1 - x0 + g * x1,
    b: x3 - x0 + h * x3,
    c: x0,
    d: y1 - y0 + g * y1,
    e: y3 - y0 + h * y3,
    f: y0,
    g,
    h,
  };
}

/** Inverse of `squareToQuad`: a point of the quad back to (u, v) on the
 * unit square. Null for a degenerate quad. */
export function quadToSquare(P: readonly (readonly number[])[]) {
  const { a, b, c, d, e, f, g, h } = squareToQuad(P);
  // Adjugate of [[a, b, c], [d, e, f], [g, h, 1]].
  const m = [
    e - f * h,
    c * h - b,
    b * f - c * e,
    f * g - d,
    a - c * g,
    c * d - a * f,
    d * h - e * g,
    b * g - a * h,
    a * e - b * d,
  ] as const;
  const det = a * m[0] + b * m[3] + c * m[6];
  if (Math.abs(det) < 1e-12) return null;
  return (x: number, y: number): Pt => {
    const w = m[6] * x + m[7] * y + m[8];
    return [(m[0] * x + m[1] * y + m[2]) / w, (m[3] * x + m[4] * y + m[5]) / w];
  };
}

/** A point of the photo turned a quarter clockwise `turns` times. */
export function turnPoint([x, y]: Pt, turns: number): Pt {
  let p: Pt = [x, y];
  for (let k = 0; k < ((turns % 4) + 4) % 4; k++) p = [1 - p[1], p[0]];
  return p;
}

/**
 * Word boxes of the uncropped photo moved onto the cropped one (`quad` on
 * the photo turned `turns` times), so highlights still sit on their words.
 * Words outside the crop get boxes outside 0–1.
 */
export function boxesOnCrop<W extends { b: number[] }>(
  words: W[],
  quad: Quad,
  turns: number,
): W[] {
  const inv = quadToSquare(quad);
  if (!inv) return words;
  return words.map((w) => {
    const [l = 0, t = 0, r = 0, btm = 0] = w.b;
    const pts = (
      [
        [l, t],
        [r, t],
        [r, btm],
        [l, btm],
      ] as Pt[]
    ).map((p) => {
      const [x, y] = turnPoint(p, turns);
      return inv(x, y);
    });
    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    return {
      ...w,
      b: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)],
    };
  });
}

/** An auto-crop is applied only when it trims at least this much. */
export const AUTO_CROP_BELOW = 0.85;

/**
 * The best guess at where the bill is, from the paper's corners (found by
 * the device) and the words: the paper when it holds all the text, else the
 * box around the text, else nothing.
 */
export function pickQuad(
  paper: Quad | null,
  words: CropWord[],
  width: number,
  height: number,
): { quad: Quad; from: "paper" | "text" } | null {
  const text = textQuad(words, width, height);
  if (paper && isConvex(paper) && (!text || contains(paper, text)))
    return { quad: paper, from: "paper" };
  if (text) return { quad: text, from: "text" };
  return null;
}
