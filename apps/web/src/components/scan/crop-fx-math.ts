import { type Pt, type Quad, squareToQuad } from "./crop";

export type Corners = [Pt, Pt, Pt, Pt];

const GLOW = ["#ff4fd8", "#a35cff", "#4d8dff", "#2de2e6", "#ffb547"].map(
  (h) => [
    Number.parseInt(h.slice(1, 3), 16),
    Number.parseInt(h.slice(3, 5), 16),
    Number.parseInt(h.slice(5, 7), 16),
  ],
);

export function glow(phase: number, alpha = 1) {
  const p = ((phase % 1) + 1) % 1;
  const f = p * GLOW.length;
  const a = GLOW[Math.floor(f) % GLOW.length]!;
  const b = GLOW[(Math.floor(f) + 1) % GLOW.length]!;
  const k = f - Math.floor(f);
  const c = (i: number) => Math.round(a[i]! + (b[i]! - a[i]!) * k);
  return `rgba(${c(0)},${c(1)},${c(2)},${alpha})`;
}

export const clamp = (v: number, lo = 0, hi = 1) =>
  Math.min(hi, Math.max(lo, v));

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export const inOut = (t: number) =>
  t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;

export const outCubic = (t: number) => 1 - (1 - t) ** 3;

export const outBack = (t: number, c = 1.70158) =>
  1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2;

export const reducedMotion = () =>
  typeof matchMedia === "function" &&
  matchMedia("(prefers-reduced-motion: reduce)").matches;

export const rectCorners = (r: DOMRect): Corners => [
  [r.left, r.top],
  [r.right, r.top],
  [r.right, r.bottom],
  [r.left, r.bottom],
];

export const quadOnRect = (q: Quad, r: DOMRect): Corners =>
  q.map(([x, y]) => [r.left + x * r.width, r.top + y * r.height]) as Corners;

export function matrix3d(w: number, h: number, c: Corners) {
  const { a, b, c: tx, d, e, f: ty, g, h: hh } = squareToQuad(c);
  const m = [
    a / w,
    d / w,
    0,
    g / w,
    b / h,
    e / h,
    0,
    hh / h,
    0,
    0,
    1,
    0,
    tx,
    ty,
    0,
    1,
  ];
  return `matrix3d(${m.map((v) => (Math.abs(v) < 1e-12 ? 0 : v)).join(",")})`;
}

export type Spark = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  hue: number;
};

export const el = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  style: Partial<CSSStyleDeclaration>,
) => {
  const n = document.createElement(tag);
  Object.assign(n.style, style);
  return n;
};

export const loaded = (img: HTMLImageElement) =>
  img.decode().catch(
    () =>
      new Promise<void>((r) => {
        img.onload = () => r();
        img.onerror = () => r();
      }),
  );
