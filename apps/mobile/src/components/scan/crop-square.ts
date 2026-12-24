import type { Quad } from "$/lib/utils/crop";

export const flat = (q: Quad) => q.flat();

export const unflat = (v: number[]): Quad => [
  [v[0]!, v[1]!],
  [v[2]!, v[3]!],
  [v[4]!, v[5]!],
  [v[6]!, v[7]!],
];

export function convex(v: number[]) {
  "worklet";
  let sign = 0;
  for (let i = 0; i < 4; i++) {
    const a = i * 2;
    const b = ((i + 1) % 4) * 2;
    const c = ((i + 2) % 4) * 2;
    const z =
      (v[b]! - v[a]!) * (v[c + 1]! - v[b + 1]!) -
      (v[b + 1]! - v[a + 1]!) * (v[c]! - v[b]!);
    if (Math.abs(z) < 1e-6) return false;
    const s = Math.sign(z);
    if (sign && s !== sign) return false;
    sign = s;
  }
  return true;
}

export function focus(v: number[], active: number) {
  "worklet";
  if (active < 4) return [v[active * 2]!, v[active * 2 + 1]!];
  const i = active - 4;
  const j = (i + 1) % 4;
  return [(v[i * 2]! + v[j * 2]!) / 2, (v[i * 2 + 1]! + v[j * 2 + 1]!) / 2];
}

export function centredSquare(fw: number, fh: number, k = 0.9): Quad {
  const side = Math.min(fw, fh) * k;
  const x = (fw - side) / 2 / fw;
  const y = (fh - side) / 2 / fh;
  const w = side / fw;
  const h = side / fh;
  return [
    [x, y],
    [x + w, y],
    [x + w, y + h],
    [x, y + h],
  ];
}

export function squared(v: number[], fw: number, fh: number): Quad {
  const xs = [v[0]!, v[2]!, v[4]!, v[6]!].map((x) => x * fw);
  const ys = [v[1]!, v[3]!, v[5]!, v[7]!].map((y) => y * fh);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  const side = Math.min(Math.max(...xs) - x, Math.max(...ys) - y);
  return unflat(squareQuad(x, y, side, fw, fh));
}

export function squareQuad(
  x: number,
  y: number,
  side: number,
  fw: number,
  fh: number,
) {
  "worklet";
  return [
    x / fw,
    y / fh,
    (x + side) / fw,
    y / fh,
    (x + side) / fw,
    (y + side) / fh,
    x / fw,
    (y + side) / fh,
  ];
}
