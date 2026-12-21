/**
 * SpentOwl brand: one owl drawn once, every logo and app icon generated from it.
 *
 *   bun brand/build.ts          → brand/svg/*.svg + brand/png/*.png (Inkscape renders the PNGs)
 *
 * Never edit the files in svg/ or png/ by hand; change the shapes or the variants here.
 */
import { copyFileSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import {
  OWL_BEAK,
  OWL_EYE_R,
  OWL_EYES,
  OWL_FACE,
  OWL_FEET,
  OWL_HEAD,
  OWL_HOLE,
  OWL_TALLY,
} from "../apps/api/src/lib/utils/owl-mark";

const OUT = import.meta.dir;
const S = 1024; // artboard; iOS masks the corners itself, so icons are full-bleed squares

/** The owl's shapes live in the shared module, so the apps' animated owl matches the icons. */
const HEAD = OWL_HEAD;
const FACE = OWL_FACE;
const EYES = OWL_EYES;
const EYE_R = OWL_EYE_R;
const HOLE = OWL_HOLE;
const BEAK = OWL_BEAK;
const TALLY = OWL_TALLY;
const FEET = OWL_FEET;

type Paint = string; // a colour or url(#id)
type Variant = {
  id: string;
  label: string;
  bg: Paint[]; // 1 colour, or 2 for a top-left → bottom-right gradient
  head: Paint[]; // 1 colour or gradient stops
  face: Paint;
  /** Fill opacity of head and face (Inkscape ignores rgba()). */
  alpha?: number;
  coin: Paint[]; // gradient stops for the coin
  rim: Paint;
  hole: Paint;
  beak: Paint;
  tally: Paint;
  /** Line-art variant: head drawn as an outline. */
  line?: boolean;
  stars?: boolean;
  glass?: boolean;
};

const GOLD = ["#fde68a", "#f59e0b"];
const VARIANTS: Variant[] = [
  {
    id: "classic",
    label: "Classic",
    bg: ["#14b8a6", "#0f5f59"],
    head: ["#ffffff"],
    face: "#e6fffb",
    coin: GOLD,
    rim: "#b45309",
    hole: "#0f3d3a",
    beak: "#f97316",
    tally: "#99f6e4",
  },
  {
    id: "midnight",
    label: "Midnight",
    bg: ["#000000"],
    head: ["#2dd4bf"],
    face: "#115e59",
    coin: GOLD,
    rim: "#b45309",
    hole: "#000000",
    beak: "#fb923c",
    tally: "#134e4a",
  },
  {
    id: "daylight",
    label: "Daylight",
    bg: ["#ffffff", "#e7f7f5"],
    head: ["#0f766e"],
    face: "#14b8a6",
    coin: GOLD,
    rim: "#b45309",
    hole: "#083b37",
    beak: "#ea580c",
    tally: "#5eead4",
  },
  {
    id: "sunset",
    label: "Sunset",
    bg: ["#fb923c", "#b4300a"],
    head: ["#ffffff"],
    face: "#fff1e6",
    coin: ["#5eead4", "#0f766e"],
    rim: "#134e4a",
    hole: "#7c2d12",
    beak: "#7c2d12",
    tally: "#fed7aa",
  },
  {
    id: "gold",
    label: "Gold",
    bg: ["#1f2937", "#0b0f17"],
    head: GOLD,
    face: "#fef3c7",
    coin: ["#5eead4", "#0f766e"],
    rim: "#042f2e",
    hole: "#0b0f17",
    beak: "#b45309",
    tally: "#92400e",
  },
  {
    id: "night",
    label: "Night owl",
    bg: ["#312e81", "#0b1026"],
    head: ["#ffffff"],
    face: "#e0e7ff",
    coin: GOLD,
    rim: "#b45309",
    hole: "#1e1b4b",
    beak: "#f97316",
    tally: "#a5b4fc",
    stars: true,
  },
  {
    id: "liquid",
    label: "Liquid",
    bg: ["#2dd4bf", "#4338ca"],
    head: ["#ffffff"],
    face: "#ffffff",
    coin: ["#ffffff", "#fde68a"],
    rim: "#b45309",
    hole: "#1e3a8a",
    beak: "#fde68a",
    tally: "#ffffff",
    alpha: 0.7,
    glass: true,
  },
  {
    id: "line",
    label: "Outline",
    bg: ["#0f172a"],
    head: ["none"],
    face: "none",
    coin: ["#0f172a", "#0f172a"],
    rim: "#e2e8f0",
    hole: "#e2e8f0",
    beak: "#e2e8f0",
    tally: "#e2e8f0",
    line: true,
  },
];

const grad = (id: string, stops: Paint[]) =>
  stops.length < 2
    ? ""
    : `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1">${stops
        .map(
          (c, i) =>
            `<stop offset="${i / (stops.length - 1)}" stop-color="${c}"/>`,
        )
        .join("")}</linearGradient>`;

const fill = (id: string, stops: Paint[]) =>
  stops.length < 2 ? stops[0] : `url(#${id})`;

/** The owl alone (no background): used by icons, the logo and the Icon Composer glyph layer. */
function owlParts(v: Variant) {
  const stroke = v.line
    ? ` stroke="${v.rim}" stroke-width="34" stroke-linejoin="round"`
    : "";
  const eyes = EYES.map(
    ({ x, y }) => `
    <circle cx="${x}" cy="${y}" r="${EYE_R}" fill="${fill("coin", v.coin)}" stroke="${v.rim}" stroke-width="${v.line ? 30 : 10}"/>
    <circle cx="${x}" cy="${y}" r="${EYE_R - 22}" fill="none" stroke="${v.rim}" stroke-width="6" opacity="${v.line ? 0 : 0.45}"/>
    <rect x="${x - HOLE / 2}" y="${y - HOLE / 2}" width="${HOLE}" height="${HOLE}" rx="10" fill="${v.hole}"/>`,
  ).join("");
  const body = `
  <path d="${FEET}" stroke="${v.line ? v.rim : v.beak}" stroke-width="16" stroke-linecap="round" fill="none"/>
  <path d="${HEAD}" fill="${v.line ? "none" : fill("head", v.head)}" fill-opacity="${v.alpha ?? 1}"${stroke}/>
  ${v.line ? "" : `<path d="${FACE}" fill="${v.face}" fill-opacity="${v.alpha ? v.alpha * 0.6 : 1}"/>`}
  <path d="${TALLY.join(" ")}" stroke="${v.tally}" stroke-width="18" stroke-linecap="round"/>`;
  const front = `${eyes}
  <path d="${BEAK}" fill="${v.beak}" stroke="${v.beak}" stroke-width="8" stroke-linejoin="round"/>`;
  return { body, front };
}

const owl = (v: Variant) => {
  const p = owlParts(v);
  return p.body + p.front;
};

function stars(): string {
  const pts = [
    [150, 160, 8],
    [860, 140, 6],
    [900, 330, 5],
    [120, 420, 5],
    [210, 860, 6],
    [880, 820, 7],
    [520, 110, 4],
  ];
  return pts
    .map(
      ([x, y, r]) =>
        `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" opacity="0.85"/>`,
    )
    .join("");
}

function icon(v: Variant): string {
  const shine = v.glass
    ? `<rect width="${S}" height="${S}" fill="url(#shine)"/>`
    : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${S} ${S}" width="${S}" height="${S}">
  <defs>${grad("bg", v.bg)}${grad("coin", v.coin)}${grad("head", v.head)}<linearGradient id="shine" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0.35"/><stop offset="0.5" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>
  <rect width="${S}" height="${S}" fill="${fill("bg", v.bg)}"/>
  ${v.stars ? stars() : ""}${shine}
  <g transform="translate(512 528) scale(0.9) translate(-512 -556)">${owl(v)}</g>
</svg>`;
}

/** Transparent glyph for the Icon Composer layer and in-app use (Classic colours). */
function glyph(v: Variant): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="190 230 644 690">
  <defs>${grad("coin", v.coin)}${grad("head", v.head)}</defs>${owl(v)}
</svg>`;
}

/** Single-colour silhouette (eyes and beak cut out): favicon mask, tinted icons, notifications. */
function mono(): string {
  const holes = EYES.map(
    ({ x, y }) =>
      `M ${x - EYE_R} ${y} a ${EYE_R} ${EYE_R} 0 1 0 ${EYE_R * 2} 0 a ${EYE_R} ${EYE_R} 0 1 0 ${-EYE_R * 2} 0 Z`,
  ).join(" ");
  const pupils = EYES.map(
    ({ x, y }) =>
      `<rect x="${x - HOLE / 2}" y="${y - HOLE / 2}" width="${HOLE}" height="${HOLE}" rx="10"/>`,
  ).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="190 230 644 690">
  <path d="${HEAD} ${holes} ${BEAK}" fill-rule="evenodd" fill="#000"/>${pupils}
  <path d="${FEET}" stroke="#000" stroke-width="16" stroke-linecap="round" fill="none"/>
</svg>`;
}

/** Horizontal lockup: owl + wordmark. The wordmark font is a placeholder until a licensed font is chosen. */
function lockup(dark: boolean): string {
  const v = VARIANTS[0];
  const ink = dark ? "#ffffff" : "#0f172a";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 512">
  <defs>${grad("coin", v.coin)}${grad("bg", v.bg)}${grad("head", v.head)}</defs>
  <rect x="16" y="16" width="480" height="480" rx="108" fill="url(#bg)"/>
  <g transform="translate(256 262) scale(0.5) translate(-512 -556)">${owl(v)}</g>
  <text x="560" y="318" font-family="Avenir Next, system-ui, sans-serif" font-weight="700" font-size="190" letter-spacing="-4" fill="${ink}">Spent<tspan fill="${dark ? "#2dd4bf" : "#0f766e"}">Owl</tspan></text>
</svg>`;
}

mkdirSync(join(OUT, "svg/icons"), { recursive: true });
mkdirSync(join(OUT, "png/icons"), { recursive: true });

const files: Record<string, string> = {
  "svg/glyph.svg": glyph(VARIANTS[0]),
  "svg/glyph-mono.svg": mono(),
  "svg/lockup-light.svg": lockup(false),
  "svg/lockup-dark.svg": lockup(true),
};
for (const v of VARIANTS) files[`svg/icons/${v.id}.svg`] = icon(v);
for (const [path, svg] of Object.entries(files))
  writeFileSync(join(OUT, path), `${svg.trim()}\n`);

/** Every icon at 1024 (App Store / alternate icons) plus the in-app picker thumbnail at 180. */
const jobs: [string, string, number][] = [];
for (const v of VARIANTS) {
  jobs.push([`svg/icons/${v.id}.svg`, `png/icons/${v.id}.png`, 1024]);
  jobs.push([`svg/icons/${v.id}.svg`, `png/icons/${v.id}@180.png`, 180]);
}
jobs.push(["svg/glyph.svg", "png/glyph.png", 1024]);
jobs.push(["svg/lockup-light.svg", "png/lockup-light.png", 1600]);
jobs.push(["svg/lockup-dark.svg", "png/lockup-dark.png", 1600]);

for (const [src, dst, w] of jobs) {
  const r = Bun.spawnSync([
    "inkscape",
    join(OUT, src),
    "--export-type=png",
    `--export-filename=${join(OUT, dst)}`,
    `--export-width=${w}`,
  ]);
  if (r.exitCode !== 0)
    throw new Error(`inkscape failed on ${src}: ${r.stderr.toString()}`);
}
/** Contact sheet of every icon, for review. */
const sheet = Bun.spawnSync([
  "magick",
  ...VARIANTS.map((v) => join(OUT, `png/icons/${v.id}@180.png`)),
  "+append",
  join(OUT, "png/preview.png"),
]);
if (sheet.exitCode !== 0)
  console.warn("magick missing: skipped png/preview.png");
writeFileSync(
  join(OUT, "variants.json"),
  `${JSON.stringify(
    VARIANTS.map(({ id, label }) => ({ id, label })),
    null,
    2,
  )}\n`,
);
process.stdout.write(
  `wrote ${Object.keys(files).length} svg, ${jobs.length} png\n`,
);

/* ── iOS / Android app assets (apps/mobile/assets) ─────────────────────────── */

const MOBILE = join(OUT, "../apps/mobile");
const ASSETS = join(MOBILE, "assets");

/** Every PNG that ships inside an app or the web build; `optimize` shrinks them at the end. */
const shipped: string[] = [];
const ship = (from: string, to: string) => {
  copyFileSync(from, to);
  shipped.push(to);
};
const render = (src: string, dst: string, w: number, h = w) => {
  shipped.push(dst);
  const r = Bun.spawnSync([
    "inkscape",
    src,
    "--export-type=png",
    `--export-filename=${dst}`,
    `--export-width=${w}`,
    `--export-height=${h}`,
  ]);
  if (r.exitCode !== 0)
    throw new Error(`inkscape failed on ${src}: ${r.stderr.toString()}`);
};
const tmp = (name: string, svg: string) => {
  const p = join(OUT, `svg/.${name}.svg`);
  writeFileSync(p, svg);
  return p;
};
const classic = VARIANTS[0];

/** Main iOS icon: an Icon Composer bundle, so iOS 26+ draws the Default / Dark / Clear / Tinted
 * looks itself (Xcode also flattens it for iOS 18–25). Two layers, so tinted and clear keep the
 * coin eyes and beak apart from the body: the body at the back, the eyes and beak in front with
 * their own glass. Dark mode swaps the teal fill for a deep teal instead of plain black.
 * Expo copies the bundle into the project. */
const BUNDLE = join(ASSETS, "spentowl.icon");
rmSync(join(BUNDLE, "Assets"), { recursive: true, force: true });
mkdirSync(join(BUNDLE, "Assets"), { recursive: true });
const parts = owlParts(classic);
const layerSvg = (body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="190 230 644 690" width="580" height="621">
  <defs>${grad("coin", classic.coin)}${grad("head", classic.head)}</defs>${body}
</svg>
`;
writeFileSync(join(BUNDLE, "Assets/owl-body.svg"), layerSvg(parts.body));
writeFileSync(join(BUNDLE, "Assets/owl-eyes.svg"), layerSvg(parts.front));
const srgb = (hex: number[]) =>
  `extended-srgb:${hex.map((n) => (n / 255).toFixed(5)).join(",")},1.00000`;
const at = { scale: 1, "translation-in-points": [0, 16] };
writeFileSync(
  join(BUNDLE, "icon.json"),
  `${JSON.stringify(
    {
      "fill-specializations": [
        { value: { "automatic-gradient": srgb([0x14, 0xb8, 0xa6]) } },
        {
          appearance: "dark",
          value: { "automatic-gradient": srgb([0x0b, 0x4f, 0x4a]) },
        },
      ],
      groups: [
        {
          name: "eyes",
          layers: [
            { "image-name": "owl-eyes.svg", name: "eyes", position: at },
          ],
          shadow: { kind: "layer-color", opacity: 0.5 },
          translucency: { enabled: true, value: 0.2 },
          specular: true,
        },
        {
          name: "body",
          layers: [
            { "image-name": "owl-body.svg", name: "body", position: at },
          ],
          shadow: { kind: "neutral", opacity: 0.5 },
          translucency: { enabled: true, value: 0.4 },
        },
      ],
      "supported-platforms": { circles: ["watchOS"], squares: "shared" },
    },
    null,
    2,
  )}\n`,
);

/** Alternate icons (Settings → App icon): 1024 PNG each, plus a thumbnail for the picker. The
 * plugin `plugins/with-alternate-icons.js` turns these into asset-catalog icon sets. */
mkdirSync(join(ASSETS, "icons"), { recursive: true });
for (const v of VARIANTS) {
  ship(join(OUT, `png/icons/${v.id}.png`), join(ASSETS, `icons/${v.id}.png`));
  render(
    join(OUT, `svg/icons/${v.id}.svg`),
    join(ASSETS, `icons/${v.id}-thumb.png`),
    120,
  );
}
writeFileSync(
  join(ASSETS, "icons/variants.json"),
  `${JSON.stringify(
    VARIANTS.map(({ id, label }) => ({ id, label })),
    null,
    2,
  )}\n`,
);

/** Fallback flat icon, splash glyph. */
render(
  join(OUT, "svg/icons/classic.svg"),
  join(ASSETS, "images/icon.png"),
  1024,
);
render(
  join(OUT, "svg/glyph.svg"),
  join(ASSETS, "images/splash-icon.png"),
  600,
  643,
);

/** Android adaptive icon: the owl inside the 66% safe zone, teal background, one-colour monochrome. */
const inner = (body: string, defs = "") =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${S} ${S}"><defs>${defs}</defs>
  <g transform="translate(512 512) scale(0.58) translate(-512 -575)">${body}</g></svg>`;
render(
  tmp(
    "android-fg",
    inner(
      owl(classic),
      grad("coin", classic.coin) + grad("head", classic.head),
    ),
  ),
  join(ASSETS, "images/android-icon-foreground.png"),
  1024,
);
render(
  tmp(
    "android-bg",
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${S} ${S}"><defs>${grad("bg", classic.bg)}</defs><rect width="${S}" height="${S}" fill="url(#bg)"/></svg>`,
  ),
  join(ASSETS, "images/android-icon-background.png"),
  1024,
);
render(
  tmp(
    "android-mono",
    inner(
      mono()
        .replace(/^<svg[^>]*>/, "")
        .replace("</svg>", "")
        .replaceAll("#000", "#fff")
        .replace(/<rect /g, '<rect fill="#fff" '),
    ),
  ),
  join(ASSETS, "images/android-icon-monochrome.png"),
  1024,
);

/** The widget extension's own icon set (shown in Settings → Notifications etc.). */
const WIDGET_SET = join(
  MOBILE,
  "targets/widget/Assets.xcassets/AppIcon.appiconset",
);
const contents = (await Bun.file(join(WIDGET_SET, "Contents.json")).json()) as {
  images: { size?: string; scale?: string; filename?: string }[];
};
for (const img of contents.images) {
  if (!img.filename) continue;
  const pt = Number.parseFloat(img.size ?? "1024");
  const px = Math.round(pt * Number.parseFloat(img.scale ?? "1"));
  render(
    join(OUT, "svg/icons/classic.svg"),
    join(WIDGET_SET, img.filename),
    px,
  );
}
/** The owl for the Live Activity (Dynamic Island, lock screen): the Midnight owl, drawn for a
 * black background, as `Image("Owl")`. 24 pt wide at 1x/2x/3x; Live Activity images must stay
 * small, so no 1024 PNG here. */
const OWL_SET = join(MOBILE, "targets/widget/Assets.xcassets/Owl.imageset");
rmSync(OWL_SET, { recursive: true, force: true });
mkdirSync(OWL_SET, { recursive: true });
const midnight = VARIANTS.find((v) => v.id === "midnight") ?? classic;
const owlSrc = tmp("widget-owl", glyph(midnight));
for (const scale of [1, 2, 3])
  render(
    owlSrc,
    join(OWL_SET, `owl@${scale}x.png`),
    24 * scale,
    Math.round(((24 * 690) / 644) * scale),
  );
writeFileSync(
  join(OWL_SET, "Contents.json"),
  `${JSON.stringify(
    {
      images: [1, 2, 3].map((s) => ({
        filename: `owl@${s}x.png`,
        idiom: "universal",
        scale: `${s}x`,
      })),
      info: { author: "xcode", version: 1 },
    },
    null,
    2,
  )}\n`,
);
process.stdout.write(
  "wrote apps/mobile/assets (spentowl.icon, icons/, images/) and the widget icon set\n",
);

/* ── Web (apps/web/public) ─────────────────────────────────────────────────── */

const WEB = join(OUT, "../apps/web/public");
/** Classic icon with rounded corners (browsers don't mask favicons or "any" PWA icons). */
const rounded = icon(classic).replace(
  `<rect width="${S}" height="${S}" fill="url(#bg)"/>`,
  `<rect width="${S}" height="${S}" rx="230" fill="url(#bg)"/>`,
);
writeFileSync(join(WEB, "favicon.svg"), `${rounded.trim()}\n`);
writeFileSync(join(WEB, "owl.svg"), `${glyph(classic).trim()}\n`);
const roundedSrc = join(WEB, "favicon.svg");
render(roundedSrc, join(WEB, "favicon-16.png"), 16);
render(roundedSrc, join(WEB, "favicon-32.png"), 32);
render(roundedSrc, join(WEB, "pwa-192.png"), 192);
render(roundedSrc, join(WEB, "pwa-512.png"), 512);
/** iOS rounds apple-touch-icon itself, so full-bleed. */
render(
  join(OUT, "svg/icons/classic.svg"),
  join(WEB, "apple-touch-icon.png"),
  180,
);
/** Maskable: full-bleed background, owl inside the 80% safe circle. */
render(
  tmp(
    "maskable",
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${S} ${S}"><defs>${grad("bg", classic.bg)}${grad("coin", classic.coin)}${grad("head", classic.head)}</defs>
  <rect width="${S}" height="${S}" fill="url(#bg)"/>
  <g transform="translate(512 512) scale(0.7) translate(-512 -556)">${owl(classic)}</g></svg>`,
  ),
  join(WEB, "pwa-maskable-512.png"),
  512,
);
process.stdout.write("wrote apps/web/public (favicons, PWA icons, owl.svg)\n");

/* ── Shrink what ships ─────────────────────────────────────────────────────── */

/**
 * Opaque images lose their alpha channel (App Store icons must not have one), then pngquant
 * picks a palette only if it stays visually lossless (else the file is kept as rendered), then
 * oxipng recompresses losslessly. Icons are gradients, so this takes ~65% off each.
 */
const run = (cmd: string[], okCodes = [0]) => {
  const r = Bun.spawnSync(cmd);
  if (!okCodes.includes(r.exitCode ?? -1))
    throw new Error(`${cmd[0]} failed: ${r.stderr.toString()}`);
  return r.stdout.toString().trim();
};
const sizeOf = (paths: string[]) =>
  paths.reduce((n, p) => n + Bun.file(p).size, 0);
const before = sizeOf(shipped);
for (const png of shipped) {
  if (run(["magick", "identify", "-format", "%[opaque]", png]) === "True")
    run(["magick", png, "-alpha", "off", png]);
  // 98: quality floor not reached, 99: no smaller result; both keep the file as it is.
  run(
    [
      "pngquant",
      "--quality=90-100",
      "--speed=1",
      "--strip",
      "--skip-if-larger",
      "-f",
      "--ext",
      ".png",
      png,
    ],
    [0, 98, 99],
  );
  run(["oxipng", "-o", "max", "--strip", "safe", "-q", png]);
}
process.stdout.write(
  `optimized ${shipped.length} png: ${Math.round(before / 1024)} KB → ${Math.round(sizeOf(shipped) / 1024)} KB\n`,
);
