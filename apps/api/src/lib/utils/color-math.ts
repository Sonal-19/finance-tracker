type Rgb = [number, number, number];

const HEX = /^#[0-9a-f]{6}$/;

export const isHex = (v: unknown): v is string =>
  typeof v === "string" && HEX.test(v.toLowerCase());

export function normalizeHex(v: string): string | null {
  let s = v.trim().toLowerCase();
  if (!s.startsWith("#")) s = `#${s}`;
  if (/^#[0-9a-f]{3}$/.test(s))
    s = `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}`;
  return HEX.test(s) ? s : null;
}

function rgb(hex: string): Rgb {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function hex([r, g, b]: Rgb) {
  const c = (x: number) =>
    Math.round(Math.min(255, Math.max(0, x)))
      .toString(16)
      .padStart(2, "0");
  return `#${c(r)}${c(g)}${c(b)}`;
}

export function withAlpha(color: string, alpha: number) {
  const a = Math.round(Math.min(1, Math.max(0, alpha)) * 255);
  return `${color.slice(0, 7)}${a.toString(16).padStart(2, "0")}`;
}

export function mix(a: string, b: string, t: number) {
  const x = rgb(a);
  const y = rgb(b);
  return hex([0, 1, 2].map((i) => x[i]! + (y[i]! - x[i]!) * t) as Rgb);
}

const toLinear = (c: number) => {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};

const fromLinear = (c: number) =>
  255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

export function luminance(color: string) {
  const [r, g, b] = rgb(color).map(toLinear) as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [
    number,
    number,
  ];
  return (hi + 0.05) / (lo + 0.05);
}

export function ensureContrast(fg: string, bg: string, min: number) {
  if (contrast(fg, bg) >= min) return fg;
  const target =
    contrast("#000000", bg) > contrast("#ffffff", bg) ? "#000000" : "#ffffff";
  for (let t = 0.05; t < 1; t += 0.05) {
    const next = mix(fg, target, t);
    if (contrast(next, bg) >= min) return next;
  }
  return target;
}

export function onColor(bg: string) {
  const light = "#ffffff";
  const dark = mix(bg, "#000000", 0.85);
  return contrast(light, bg) >= contrast(dark, bg) ? light : dark;
}

function oklab(color: string): Rgb {
  const [r, g, b] = rgb(color).map(toLinear) as Rgb;
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function fromOklab([L, a, b]: Rgb): Rgb {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

// Darkens by perceived lightness (0-1), so the hue stays rich; mixing with black greys it.
export function deepen(color: string, lightness: number) {
  const [l, a, b] = oklab(color);
  const next = Math.min(l, lightness);
  for (let keep = 1; keep > 0; keep -= 0.02) {
    const lin = fromOklab([next, a * keep, b * keep]);
    if (lin.every((v) => v >= -0.0005 && v <= 1.0005))
      return hex(lin.map((v) => fromLinear(Math.max(0, v))) as Rgb);
  }
  return hex(fromOklab([next, 0, 0]).map(fromLinear) as Rgb);
}

export const lightnessOf = (color: string) => oklab(color)[0];

export function colorDistance(a: string, b: string) {
  const [l1, a1, b1] = oklab(a);
  const [l2, a2, b2] = oklab(b);
  return 100 * Math.hypot(l1 - l2, a1 - a2, b1 - b2);
}

const CVD = {
  protanopia: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  deuteranopia: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
  tritanopia: [
    [1.255528, -0.076749, -0.178779],
    [-0.078411, 0.930809, 0.147602],
    [0.004733, 0.691367, 0.3039],
  ],
} as const;

export type Vision = keyof typeof CVD;

export function simulateCvd(color: string, vision: Vision) {
  const lin = rgb(color).map(toLinear);
  const m = CVD[vision];
  return hex(
    m.map((row) =>
      fromLinear(
        Math.min(
          1,
          Math.max(0, row[0] * lin[0]! + row[1] * lin[1]! + row[2] * lin[2]!),
        ),
      ),
    ) as Rgb,
  );
}

export function separation(a: string, b: string, under = 12) {
  const normal = colorDistance(a, b);
  if (normal < under) return { distance: normal, vision: "normal" };
  let worst = { distance: normal, vision: "normal" as string };
  for (const v of Object.keys(CVD) as Vision[]) {
    const d = colorDistance(simulateCvd(a, v), simulateCvd(b, v));
    if (d < worst.distance) worst = { distance: d, vision: v };
  }
  return worst;
}
