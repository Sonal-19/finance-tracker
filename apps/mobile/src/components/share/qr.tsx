import {
  OWL_BEAK,
  OWL_CLASSIC,
  OWL_EYE_R,
  OWL_EYES,
  OWL_FACE,
  OWL_FEET,
  OWL_HEAD,
  OWL_HOLE,
  OWL_TALLY,
} from "$/lib/utils/owl-mark";
import { DEFAULT_QR_STYLE, type QrStyle } from "$/lib/utils/share";
import { QR_COLORS } from "$/lib/utils/theme";
import { useId, useMemo } from "react";
import Svg, {
  Defs,
  G,
  LinearGradient,
  Path,
  Rect,
  Stop,
} from "react-native-svg";

import { FtQr } from "../../../modules/ft-native";

const FINDER = 7;
/** Share of the symbol's width the owl badge covers; level H recovers up to 30% damage. */
const BADGE = 0.24;

type Grid = { n: number; dark: (x: number, y: number) => boolean };

function gridOf(value: string, withLogo: boolean): Grid {
  const rows = FtQr?.rows(value, withLogo ? "H" : "M") ?? [];
  return {
    n: rows.length,
    dark: (x, y) => rows[y]?.[x] === "1",
  };
}

const isFinder = (n: number, x: number, y: number) =>
  (x < FINDER && y < FINDER) ||
  (x >= n - FINDER && y < FINDER) ||
  (x < FINDER && y >= n - FINDER);

/** Odd and centred, so the cleared square sits on whole modules. */
function badgeBox(n: number) {
  let side = Math.round(n * BADGE);
  if (side % 2 === 0) side++;
  const start = (n - side) / 2;
  return { start, side };
}

const square = (x: number, y: number) => `M${x} ${y}h1v1h-1z`;

const dot = (x: number, y: number) =>
  `M${x + 0.07} ${y + 0.5}a.43 .43 0 1 0 .86 0a.43 .43 0 1 0 -.86 0z`;

/** Corners round where neither side touches a neighbour, so runs of modules melt together. */
function smooth(x: number, y: number, on: (x: number, y: number) => boolean) {
  const up = on(x, y - 1);
  const down = on(x, y + 1);
  const left = on(x - 1, y);
  const right = on(x + 1, y);
  const r = 0.5;
  const tl = !up && !left ? r : 0;
  const tr = !up && !right ? r : 0;
  const br = !down && !right ? r : 0;
  const bl = !down && !left ? r : 0;
  return (
    `M${x + tl} ${y}H${x + 1 - tr}` +
    (tr ? `a${r} ${r} 0 0 1 ${r} ${r}` : "") +
    `V${y + 1 - br}` +
    (br ? `a${r} ${r} 0 0 1 ${-r} ${r}` : "") +
    `H${x + bl}` +
    (bl ? `a${r} ${r} 0 0 1 ${-r} ${-r}` : "") +
    `V${y + tl}` +
    (tl ? `a${r} ${r} 0 0 1 ${r} ${-r}` : "") +
    "z"
  );
}

function roundRect(x: number, y: number, side: number, r: number) {
  const s = side - 2 * r;
  return `M${x + r} ${y}h${s}a${r} ${r} 0 0 1 ${r} ${r}v${s}a${r} ${r} 0 0 1 ${-r} ${r}h${-s}a${r} ${r} 0 0 1 ${-r} ${-r}v${-s}a${r} ${r} 0 0 1 ${r} ${-r}z`;
}

/** The three corner eyes: square for classic, rounded for the softer styles. */
function finder(x: number, y: number, style: QrStyle) {
  const round = style !== "square";
  return (
    roundRect(x, y, 7, round ? 2.2 : 0) +
    roundRect(x + 1, y + 1, 5, round ? 1.4 : 0) +
    roundRect(x + 2, y + 2, 3, round ? (style === "dots" ? 1.5 : 0.9) : 0)
  );
}

function modulesPath(grid: Grid, style: QrStyle, logo: boolean) {
  const { n } = grid;
  const { start, side } = badgeBox(n);
  const hidden = (x: number, y: number) =>
    isFinder(n, x, y) ||
    (logo && x >= start && x < start + side && y >= start && y < start + side);
  const on = (x: number, y: number) => grid.dark(x, y) && !hidden(x, y);
  let d = "";
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      if (!on(x, y)) continue;
      d +=
        style === "dots"
          ? dot(x, y)
          : style === "smooth"
            ? smooth(x, y, on)
            : square(x, y);
    }
  return d;
}

/** The app icon in miniature: teal tile and owl, drawn as vectors so it stays sharp in any picture. */
function OwlBadge({ x, size, id }: { x: number; size: number; id: string }) {
  const pad = size * 0.08;
  const tile = size - 2 * pad;
  const k = tile / 1024;
  return (
    <G>
      <Rect
        x={x}
        y={x}
        width={size}
        height={size}
        rx={size * 0.26}
        fill={QR_COLORS.bg}
      />
      <G transform={`translate(${x + pad} ${x + pad}) scale(${k})`}>
        <Rect width={1024} height={1024} rx={230} fill={`url(#${id}bg)`} />
        <G transform="translate(512 528) scale(0.9) translate(-512 -556)">
          <Path
            d={OWL_FEET}
            stroke={OWL_CLASSIC.beak}
            strokeWidth={16}
            strokeLinecap="round"
            fill="none"
          />
          <Path d={OWL_HEAD} fill={OWL_CLASSIC.head} />
          <Path d={OWL_FACE} fill={OWL_CLASSIC.face} />
          <Path
            d={OWL_TALLY.join(" ")}
            stroke={OWL_CLASSIC.tally}
            strokeWidth={18}
            strokeLinecap="round"
          />
          {OWL_EYES.map((e) => (
            <G key={e.x}>
              <Path
                d={`M${e.x - OWL_EYE_R} ${e.y}a${OWL_EYE_R} ${OWL_EYE_R} 0 1 0 ${OWL_EYE_R * 2} 0a${OWL_EYE_R} ${OWL_EYE_R} 0 1 0 ${-OWL_EYE_R * 2} 0z`}
                fill={`url(#${id}coin)`}
                stroke={OWL_CLASSIC.rim}
                strokeWidth={10}
              />
              <Rect
                x={e.x - OWL_HOLE / 2}
                y={e.y - OWL_HOLE / 2}
                width={OWL_HOLE}
                height={OWL_HOLE}
                rx={10}
                fill={OWL_CLASSIC.hole}
              />
            </G>
          ))}
          <Path
            d={OWL_BEAK}
            fill={OWL_CLASSIC.beak}
            stroke={OWL_CLASSIC.beak}
            strokeWidth={8}
            strokeLinejoin="round"
          />
        </G>
      </G>
    </G>
  );
}

/**
 * A QR code of `value` (a `upiLink` or a page URL), dark on white in every
 * theme so any scanner reads it, with the SpentOwl badge in the middle
 * unless `logo` is off. No quiet zone: the caller pads it.
 */
export function Qr({
  value,
  size,
  style = DEFAULT_QR_STYLE,
  logo = true,
}: {
  value: string;
  size: number;
  style?: QrStyle;
  logo?: boolean;
}) {
  const id = useId().replace(/:/g, "");
  const { n, modules, finders, badge } = useMemo(() => {
    const grid = gridOf(value, logo);
    const n = grid.n;
    const box = badgeBox(n);
    return {
      n,
      modules: modulesPath(grid, style, logo),
      finders:
        finder(0, 0, style) +
        finder(n - FINDER, 0, style) +
        finder(0, n - FINDER, style),
      badge: { x: box.start - 0.15, size: box.side + 0.3 },
    };
  }, [value, style, logo]);
  if (!n) return <Svg width={size} height={size} />;
  return (
    <Svg width={size} height={size} viewBox={`0 0 ${n} ${n}`}>
      <Defs>
        <LinearGradient id={`${id}bg`} x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={OWL_CLASSIC.bg[0]} />
          <Stop offset="1" stopColor={OWL_CLASSIC.bg[1]} />
        </LinearGradient>
        <LinearGradient id={`${id}coin`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={OWL_CLASSIC.coin[0]} />
          <Stop offset="1" stopColor={OWL_CLASSIC.coin[1]} />
        </LinearGradient>
      </Defs>
      <Rect width={n} height={n} fill={QR_COLORS.bg} />
      <Path d={modules} fill={QR_COLORS.fg} />
      <Path d={finders} fill={QR_COLORS.fg} fillRule="evenodd" />
      {logo && <OwlBadge x={badge.x} size={badge.size} id={id} />}
    </Svg>
  );
}
