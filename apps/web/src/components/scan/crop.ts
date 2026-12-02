// Receipt cropping, all on the device (no extra Google call): finds where the
// bill is in the photo and flattens it. Loaded only when a scan comes back
// or the crop editor opens.
//
// Google's OCR doesn't report the paper's edges, so two guesses are combined:
//  - the paper: the biggest bright patch of a downscaled copy (receipts are
//    white on a darker table), its four extreme points as corners;
//  - the text: the smallest (possibly tilted) rectangle around every word the
//    scan found, padded. Always available after a scan, and used when the
//    paper can't be told from the background.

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
function area(q: Pt[], w = 1, h = 1) {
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

/**
 * The smallest rectangle (at any angle, found along the hull's edges) around
 * every word, padded by `pad` of the shorter image side. Null without words.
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

  let best: { a: number; ux: number; uy: number; box: number[] } | null = null;
  for (let i = 0; i < h.length; i++) {
    const [x1, y1] = h[i]!;
    const [x2, y2] = h[(i + 1) % h.length]!;
    const len = Math.hypot(x2 - x1, y2 - y1);
    if (!len) continue;
    const ux = (x2 - x1) / len;
    const uy = (y2 - y1) / len;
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
    const a = (maxU - minU) * (maxV - minV);
    if (!best || a < best.a)
      best = { a, ux, uy, box: [minU, maxU, minV, maxV] };
  }
  if (!best) return null;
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

// ── From the pixels ────────────────────────────────────────────────────────

const SMALL = 256;

/** Otsu's threshold of a 0–255 histogram. */
function otsu(hist: Uint32Array, total: number) {
  let sum = 0;
  for (let i = 0; i < 256; i++) sum += i * hist[i]!;
  let sumB = 0;
  let wB = 0;
  let best = 0;
  let at = 128;
  for (let i = 0; i < 256; i++) {
    wB += hist[i]!;
    if (!wB) continue;
    const wF = total - wB;
    if (!wF) break;
    sumB += i * hist[i]!;
    const mB = sumB / wB;
    const mF = (sum - sumB) / wF;
    const between = wB * wF * (mB - mF) ** 2;
    if (between > best) {
      best = between;
      at = i;
    }
  }
  return at;
}

/**
 * The paper: the largest bright, unsaturated patch on a small copy, its
 * corners being the points furthest towards each corner of the image. Null
 * when no patch looks like a sheet (too small, the whole photo, or ragged).
 */
export function paperQuad(
  img: CanvasImageSource,
  width: number,
  height: number,
) {
  const k = SMALL / Math.max(width, height);
  const w = Math.max(8, Math.round(width * k));
  const h = Math.max(8, Math.round(height * k));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(img, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);

  // "Paper-ness": bright and grey. Coloured backgrounds score low even when bright.
  const score = new Uint8Array(w * h);
  const hist = new Uint32Array(256);
  for (let i = 0; i < w * h; i++) {
    const r = data[i * 4]!;
    const g = data[i * 4 + 1]!;
    const b = data[i * 4 + 2]!;
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    const sat = Math.max(r, g, b) - Math.min(r, g, b);
    const s = Math.max(0, Math.min(255, Math.round(lum - sat * 0.6)));
    score[i] = s;
    hist[s]!++;
  }
  const thr = otsu(hist, w * h);
  const mask = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) mask[i] = score[i]! > thr ? 1 : 0;

  // Largest 4-connected bright patch.
  const label = new Int32Array(w * h);
  const stack = new Int32Array(w * h);
  let bestId = 0;
  let bestSize = 0;
  let id = 0;
  for (let s = 0; s < w * h; s++) {
    if (!mask[s] || label[s]) continue;
    id++;
    let top = 0;
    stack[top++] = s;
    label[s] = id;
    let size = 0;
    while (top) {
      const i = stack[--top]!;
      size++;
      const x = i % w;
      const push = (n: number) => {
        if (!mask[n] || label[n]) return;
        label[n] = id;
        stack[top++] = n;
      };
      if (x > 0) push(i - 1);
      if (x < w - 1) push(i + 1);
      if (i >= w) push(i - w);
      if (i < w * (h - 1)) push(i + w);
    }
    if (size > bestSize) {
      bestSize = size;
      bestId = id;
    }
  }
  if (!bestId || bestSize < w * h * 0.08) return null;

  // Extreme points along the diagonals are the sheet's corners.
  let tl: Pt = [w, h];
  let tr: Pt = [0, h];
  let br: Pt = [0, 0];
  let bl: Pt = [w, 0];
  let touches = 0;
  for (let i = 0; i < w * h; i++) {
    if (label[i] !== bestId) continue;
    const x = i % w;
    const y = (i - x) / w;
    if (x === 0 || y === 0 || x === w - 1 || y === h - 1) touches++;
    if (x + y < tl[0] + tl[1]) tl = [x, y];
    if (x - y > tr[0] - tr[1]) tr = [x, y];
    if (x + y > br[0] + br[1]) br = [x, y];
    if (y - x > bl[1] - bl[0]) bl = [x, y];
  }
  const q: Quad = [tl, tr, br, bl].map(([x, y]) => [
    clamp01((x + 0.5) / w),
    clamp01((y + 0.5) / h),
  ]) as Quad;
  const cover = area(q);
  // The patch must fill its quad (a sheet, not a blob) and not be the whole
  // frame or run along the photo's border (that's a bright background).
  if (!isConvex(q) || cover < 0.1 || cover > 0.97) return null;
  if (bestSize / (cover * w * h) < 0.82) return null;
  if (touches > (w + h) * 0.6) return null;
  return q;
}

/** Whether every point of `inner` lies inside `outer` (with some slack). */
function contains(outer: Quad, inner: Quad, slack = 0.02) {
  return inner.every(([px, py]) =>
    outer.every(([ax, ay], i) => {
      const [bx, by] = outer[(i + 1) % 4]!;
      const len = Math.hypot(bx - ax, by - ay) || 1;
      return ((bx - ax) * (py - ay) - (by - ay) * (px - ax)) / len >= -slack;
    }),
  );
}

/**
 * The best guess at where the bill is: the paper when it was found and holds
 * all the text, else the box around the text, else nothing.
 */
export function autoQuad(
  img: CanvasImageSource,
  width: number,
  height: number,
  words: CropWord[],
): { quad: Quad; from: "paper" | "text" } | null {
  const text = textQuad(words, width, height);
  let paper: Quad | null = null;
  try {
    paper = paperQuad(img, width, height);
  } catch {
    paper = null;
  }
  if (paper && (!text || contains(paper, text)))
    return { quad: paper, from: "paper" };
  if (text) return { quad: text, from: "text" };
  return null;
}

// ── Images ─────────────────────────────────────────────────────────────────

export async function loadImage(src: Blob) {
  const url = URL.createObjectURL(src);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** The image turned a quarter clockwise `turns` times, on a canvas. */
export function rotated(
  img: HTMLImageElement | HTMLCanvasElement,
  turns: number,
) {
  const t = ((turns % 4) + 4) % 4;
  const w = img instanceof HTMLImageElement ? img.naturalWidth : img.width;
  const h = img instanceof HTMLImageElement ? img.naturalHeight : img.height;
  const canvas = document.createElement("canvas");
  canvas.width = t % 2 ? h : w;
  canvas.height = t % 2 ? w : h;
  const ctx = canvas.getContext("2d")!;
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((t * Math.PI) / 2);
  ctx.drawImage(img, -w / 2, -h / 2);
  return canvas;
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

/**
 * Flattens the quad of `src` into an upright rectangle (perspective
 * corrected, bilinear), sized by the quad's longer sides, at most `maxSide`.
 */
export function warp(src: HTMLCanvasElement, quad: Quad, maxSide = 2000) {
  const sw = src.width;
  const sh = src.height;
  const P = quad.map(([x, y]) => [x * sw, y * sh]) as [number, number][];
  const dist = (a: number[], b: number[]) =>
    Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!);
  let W = Math.max(dist(P[0]!, P[1]!), dist(P[3]!, P[2]!));
  let H = Math.max(dist(P[0]!, P[3]!), dist(P[1]!, P[2]!));
  const k = Math.min(1, maxSide / Math.max(W, H));
  W = Math.max(1, Math.round(W * k));
  H = Math.max(1, Math.round(H * k));

  const { a, b, c: x0, d, e, f: y0, g, h: hh } = squareToQuad(P);

  const sctx = src.getContext("2d", { willReadFrequently: true })!;
  const s = sctx.getImageData(0, 0, sw, sh).data;
  const out = document.createElement("canvas");
  out.width = W;
  out.height = H;
  const octx = out.getContext("2d")!;
  const dst = octx.createImageData(W, H);
  const o = dst.data;
  for (let j = 0; j < H; j++) {
    const v = (j + 0.5) / H;
    for (let i = 0; i < W; i++) {
      const u = (i + 0.5) / W;
      const z = g * u + hh * v + 1;
      const sx = Math.min(
        sw - 1.001,
        Math.max(0, (a * u + b * v + x0) / z - 0.5),
      );
      const sy = Math.min(
        sh - 1.001,
        Math.max(0, (d * u + e * v + y0) / z - 0.5),
      );
      const ix = sx | 0;
      const iy = sy | 0;
      const fx = sx - ix;
      const fy = sy - iy;
      const p00 = (iy * sw + ix) * 4;
      const p10 = p00 + 4;
      const p01 = p00 + sw * 4;
      const p11 = p01 + 4;
      const q = (j * W + i) * 4;
      for (let c = 0; c < 3; c++) {
        const top = s[p00 + c]! + (s[p10 + c]! - s[p00 + c]!) * fx;
        const bot = s[p01 + c]! + (s[p11 + c]! - s[p01 + c]!) * fx;
        o[q + c] = top + (bot - top) * fy;
      }
      o[q + 3] = 255;
    }
  }
  octx.putImageData(dst, 0, 0);
  return out;
}

/** The crop applied to `original`: turned, flattened, as a JPEG file. */
export async function cropFile(
  original: File,
  quad: Quad,
  turns: number,
): Promise<{ file: File; ratio: number }> {
  const img = await loadImage(original);
  const src = rotated(img, turns);
  const out = warp(src, quad);
  const blob = await new Promise<Blob | null>((r) =>
    out.toBlob(r, "image/jpeg", 0.9),
  );
  if (!blob) throw new Error("encode");
  return {
    file: new File([blob], original.name, { type: "image/jpeg" }),
    ratio: out.width / out.height,
  };
}
