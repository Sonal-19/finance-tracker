import { Image } from "expo-image";
import { useEffect, useMemo, useRef } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  Easing,
  type SharedValue,
  useAnimatedProps,
  useAnimatedReaction,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import Svg, {
  Defs,
  LinearGradient as SvgGradient,
  Path,
  Stop,
} from "react-native-svg";
import { scheduleOnRN } from "react-native-worklets";

import { gradient } from "@/lib/gradient";
import { haptic } from "@/lib/haptics";
import { type CropJob, useScanStore } from "@/lib/scan-store";

import { GLOW } from "./geometry";
import { TurnedImage } from "./turned-image";

/*
 * The crop animations, in the scanner's glow (the iPhone twin of the web's
 * crop-fx.ts):
 *
 * - auto: the bill's outline is traced round the photo (the outside dims, a
 *   bright head runs clockwise, each corner pops with sparks as it passes),
 *   then the bill lifts off and flattens into its new frame;
 * - manual: from the crop editor's own view, the editor falls away and the
 *   bill flattens into the photo's place;
 * - undo: the crop sinks back into its place on the photo, then lets go.
 *
 * The moving bill is one view whose four corners are moved independently:
 * its transform is the projective map (a 4×4 matrix with perspective terms)
 * from its box onto those corners, recomputed every frame on the UI thread,
 * so it really unbends rather than scaling. The real photo is hidden while
 * this plays and the hand-over is on identical pixels.
 */

const APath = Animated.createAnimatedComponent(Path);

const clamp = (v: number, lo = 0, hi = 1) => {
  "worklet";
  return Math.min(hi, Math.max(lo, v));
};
const outBack = (t: number, c: number) => {
  "worklet";
  return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2;
};

/** Heckbert's unit square → quad map, as a CSS-style matrix3d for a w×h box. */
function matrixFor(w: number, h: number, P: number[]) {
  "worklet";
  const x0 = P[0]!;
  const y0 = P[1]!;
  const x1 = P[2]!;
  const y1 = P[3]!;
  const x2 = P[4]!;
  const y2 = P[5]!;
  const x3 = P[6]!;
  const y3 = P[7]!;
  const dx1 = x1 - x2;
  const dx2 = x3 - x2;
  const dx3 = x0 - x1 + x2 - x3;
  const dy1 = y1 - y2;
  const dy2 = y3 - y2;
  const dy3 = y0 - y1 + y2 - y3;
  let g = 0;
  let hh = 0;
  const den = dx1 * dy2 - dx2 * dy1;
  if ((Math.abs(dx3) > 1e-9 || Math.abs(dy3) > 1e-9) && Math.abs(den) > 1e-12) {
    g = (dx3 * dy2 - dx2 * dy3) / den;
    hh = (dx1 * dy3 - dx3 * dy1) / den;
  }
  const a = x1 - x0 + g * x1;
  const b = x3 - x0 + hh * x3;
  const d = y1 - y0 + g * y1;
  const e = y3 - y0 + hh * y3;
  return [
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
    x0,
    y0,
    0,
    1,
  ];
}

function quadPath(c: number[]) {
  "worklet";
  return `M${c[0]} ${c[1]} L${c[2]} ${c[3]} L${c[4]} ${c[5]} L${c[6]} ${c[7]} Z`;
}

function perimeter(c: number[]) {
  "worklet";
  let total = 0;
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    total += Math.hypot(c[j * 2]! - c[i * 2]!, c[j * 2 + 1]! - c[i * 2 + 1]!);
  }
  return total;
}

/** The point `k` (0–1) of the way round the outline from the top-left. */
function along(c: number[], k: number) {
  "worklet";
  let rest = perimeter(c) * k;
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    const len = Math.hypot(
      c[j * 2]! - c[i * 2]!,
      c[j * 2 + 1]! - c[i * 2 + 1]!,
    );
    if (rest <= len || i === 3) {
      const t = len ? clamp(rest / len) : 0;
      return [
        c[i * 2]! + (c[j * 2]! - c[i * 2]!) * t,
        c[i * 2 + 1]! + (c[j * 2 + 1]! - c[i * 2 + 1]!) * t,
      ];
    }
    rest -= len;
  }
  return [c[0]!, c[1]!];
}

const tween = (
  sv: SharedValue<number>,
  value: number,
  ms: number,
  easing: (t: number) => number = Easing.linear,
) =>
  new Promise<void>((resolve) => {
    sv.set(
      withTiming(value, { duration: ms, easing }, () => {
        scheduleOnRN(resolve);
      }),
    );
  });
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const pop = () => haptic("select");

const revealScanPhoto = () => useScanStore.getState().set({ hidePhoto: false });

/** Plays the scan store's current crop job, if any. */
export function CropFx() {
  const job = useScanStore((s) => s.job);
  return job ? (
    <Play key={job.id} job={job} onReveal={revealScanPhoto} />
  ) : null;
}

/**
 * The same crop animation anywhere else (cropping an attachment): plays
 * `job`; `onReveal` is when the real (cropped) photo should show under it.
 */
export function CropPlayer(props: { job: CropJob; onReveal: () => void }) {
  return <Play key={props.job.id} {...props} />;
}

const SPARKS = 7;

function Play({ job, onReveal }: { job: CropJob; onReveal: () => void }) {
  const { kind, ghost } = job;
  const from = useMemo(() => job.from.flat(), [job.from]);
  const to = useMemo(() => job.to.flat(), [job.to]);
  // The layer's own box: the size it has where it is a plain rectangle.
  const rest = kind === "undo" ? job.from : job.to;
  const LW = Math.max(
    1,
    Math.hypot(rest[1]![0] - rest[0]![0], rest[1]![1] - rest[0]![1]),
  );
  const LH = Math.max(
    1,
    Math.hypot(rest[3]![0] - rest[0]![0], rest[3]![1] - rest[0]![1]),
  );

  const flat = useSharedValue(0);
  const dim = useSharedValue(kind === "manual" ? 1 : 0);
  const outline = useSharedValue(kind === "manual" ? 1 : 0);
  const traced = useSharedValue(kind === "auto" ? 0 : 1);
  const d0 = useSharedValue(kind === "manual" ? 1 : 0);
  const d1 = useSharedValue(kind === "manual" ? 1 : 0);
  const d2 = useSharedValue(kind === "manual" ? 1 : 0);
  const d3 = useSharedValue(kind === "manual" ? 1 : 0);
  const s0 = useSharedValue(0);
  const s1 = useSharedValue(0);
  const s2 = useSharedValue(0);
  const s3 = useSharedValue(0);
  const dots = [d0, d1, d2, d3];
  const sparks = [s0, s1, s2, s3];
  const layerOp = useSharedValue(0);
  const ghostOp = useSharedValue(kind === "manual" ? 1 : 0);
  const backOp = useSharedValue(job.backdrop ? 1 : 0);
  const sheen = useSharedValue(0);

  // Each corner on its own beat, with a soft overshoot.
  const ms = kind === "undo" ? 680 : 760;
  const stagger = kind === "undo" ? 35 : 45;
  const over = kind === "undo" ? 0.8 : 1.05;
  const corners = useDerivedValue(() => {
    const now = flat.value * ms;
    const each = ms - stagger * 3;
    const out: number[] = [];
    for (let i = 0; i < 4; i++) {
      const k = flat.value
        ? outBack(clamp((now - i * stagger) / each), over)
        : 0;
      out.push(
        from[i * 2]! + (to[i * 2]! - from[i * 2]!) * k,
        from[i * 2 + 1]! + (to[i * 2 + 1]! - from[i * 2 + 1]!) * k,
      );
    }
    return out;
  });

  // Corners pop (with sparks and a tick) as the tracing head reaches them.
  const at = useMemo(() => {
    const lens = [0, 1, 2, 3].map((i) => {
      const j = (i + 1) % 4;
      return Math.hypot(
        from[j * 2]! - from[i * 2]!,
        from[j * 2 + 1]! - from[i * 2 + 1]!,
      );
    });
    const total = lens.reduce((a, b) => a + b, 0) || 1;
    return [
      0.001,
      lens[0]!,
      lens[0]! + lens[1]!,
      lens[0]! + lens[1]! + lens[2]!,
    ].map((d, i) => (i ? d / total : d));
  }, [from]);
  useAnimatedReaction(
    () => traced.value,
    (v, prev) => {
      if (kind !== "auto") return;
      for (let i = 0; i < 4; i++) {
        if ((prev ?? 0) < at[i]! && v >= at[i]!) {
          dots[i]!.set(withSpring(1, { damping: 7, stiffness: 260 }));
          sparks[i]!.set(0);
          sparks[i]!.set(
            withTiming(1, {
              duration: 700,
              easing: Easing.out(Easing.quad),
            }),
          );
          scheduleOnRN(pop);
        }
      }
    },
  );

  // ── the sequence, once both photos can be painted ─────────────────────
  const loaded = useRef(0);
  const started = useRef(false);
  const finished = useRef(false);
  const end = () => {
    if (finished.current) return;
    finished.current = true;
    job.done();
  };
  useEffect(() => () => end(), []); // eslint-disable-line react-hooks/exhaustive-deps
  const onLoad = () => {
    loaded.current += 1;
    if (loaded.current < 2 || started.current) return;
    started.current = true;
    void run();
  };
  const reveal = onReveal;

  const run = async () => {
    const fadeOut = (sv: SharedValue<number>) =>
      tween(sv, 0, ms * 0.55, Easing.out(Easing.cubic));
    if (kind === "undo") {
      layerOp.set(1);
      job.commit();
      const up = (sv: SharedValue<number>, v = 1) =>
        tween(sv, v, ms * 0.6, Easing.out(Easing.cubic));
      void up(ghostOp);
      void up(dim, 0.8);
      void up(outline);
      for (const d of dots) void up(d);
      await tween(flat, 1, ms);
      reveal();
      const ease = Easing.out(Easing.cubic);
      void tween(dim, 0, 380, ease);
      void tween(outline, 0, 380, ease);
      for (const d of dots) void tween(d, 0, 380, ease);
      await tween(layerOp, 0, 380, ease);
      return end();
    }

    if (kind === "auto") {
      void tween(dim, 1, 420, Easing.out(Easing.cubic));
      outline.set(1);
      await tween(traced, 1, 760, Easing.inOut(Easing.cubic));
      // A breath: the finished outline pulses once.
      await tween(outline, 1.35, 90);
      await tween(outline, 1, 90);
      ghostOp.set(1);
    }
    // The layer shows exactly what the photo shows inside the outline.
    layerOp.set(1);
    job.commit();
    await wait(16);
    void fadeOut(dim);
    void fadeOut(outline);
    void fadeOut(ghostOp);
    if (job.backdrop) void fadeOut(backOp);
    haptic("light");
    await tween(flat, 1, ms);
    reveal();
    await tween(sheen, 1, 560, Easing.inOut(Easing.cubic));
    await tween(layerOp, 0, 160);
    end();
  };

  // ── styles ────────────────────────────────────────────────────────────
  const layerStyle = useAnimatedStyle(() => ({
    opacity: layerOp.value,
    transform: [{ matrix: matrixFor(LW, LH, corners.value) }],
  }));
  const sheenStyle = useAnimatedStyle(() => ({
    opacity: Math.sin(sheen.value * Math.PI),
    transform: [{ translateX: -LW * 0.5 + LW * 1.6 * sheen.value }],
  }));
  // The sheen's diagonal: corner (0, 0.3) → (1, 0.7) of its 0.45·LW × LH box, as a CSS angle.
  const sheenAngle = `${(Math.atan2(0.45 * LW, -0.4 * LH) * 180) / Math.PI}deg`;
  const ghostStyle = useAnimatedStyle(() => ({ opacity: ghostOp.value }));
  const backStyle = useAnimatedStyle(() => ({ opacity: backOp.value }));
  const r = ghost.rect;
  const dimProps = useAnimatedProps(() => ({
    d: `M${r.x} ${r.y} h${r.w} v${r.h} h${-r.w} Z ${quadPath(corners.value)}`,
    fillOpacity: 0.62 * clamp(dim.value),
  }));
  const glowProps = useAnimatedProps(() => {
    const p = perimeter(corners.value);
    return {
      d: quadPath(corners.value),
      strokeDasharray: [p * traced.value, p * 2],
      strokeOpacity: 0.35 * clamp(outline.value, 0, 1.4),
      strokeWidth: 8 * Math.max(1, outline.value),
    };
  });
  const lineProps = useAnimatedProps(() => {
    const p = perimeter(corners.value);
    return {
      d: quadPath(corners.value),
      strokeDasharray: [p * traced.value, p * 2],
      strokeOpacity: clamp(outline.value),
    };
  });
  const headStyle = useAnimatedStyle(() => {
    const [x, y] = along(corners.value, traced.value);
    const on = traced.value > 0 && traced.value < 1;
    return {
      opacity: on ? 1 : 0,
      transform: [{ translateX: x! - 11 }, { translateY: y! - 11 }],
    };
  });

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {job.backdrop ? (
        <Animated.View style={[styles.backdrop, backStyle]} />
      ) : null}
      <Animated.View
        style={[
          styles.ghost,
          {
            left: r.x,
            top: r.y,
            width: r.w,
            height: r.h,
            borderRadius: ghost.radius,
          },
          ghostStyle,
        ]}
      >
        <TurnedImage
          uri={ghost.uri}
          turns={ghost.turns}
          width={r.w}
          height={r.h}
          onLoad={onLoad}
        />
      </Animated.View>
      <Svg style={StyleSheet.absoluteFill}>
        <APath animatedProps={dimProps} fill="#06060c" fillRule="evenodd" />
      </Svg>
      <Animated.View
        style={[styles.layer, { width: LW, height: LH }, layerStyle]}
      >
        <Image
          source={{ uri: job.layer.uri }}
          style={StyleSheet.absoluteFill}
          contentFit="fill"
          onLoad={onLoad}
          onError={onLoad}
        />
        <Animated.View style={[styles.sheen, { width: LW * 0.45 }, sheenStyle]}>
          <View
            style={[
              StyleSheet.absoluteFill,
              gradient(
                [
                  "rgba(255,255,255,0)",
                  "rgba(255,255,255,0.45)",
                  "rgba(255,255,255,0)",
                ],
                sheenAngle,
              ),
            ]}
          />
        </Animated.View>
      </Animated.View>
      <Svg style={StyleSheet.absoluteFill}>
        <APath
          animatedProps={glowProps}
          fill="none"
          stroke="url(#cropGlow2)"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <APath
          animatedProps={lineProps}
          fill="none"
          stroke="url(#cropGlow2)"
          strokeWidth={2.5}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <Defs>
          <SvgGradient id="cropGlow2" x1="0" y1="0" x2="1" y2="1">
            {GLOW.map((c, i) => (
              <Stop key={c} offset={i / (GLOW.length - 1)} stopColor={c} />
            ))}
          </SvgGradient>
        </Defs>
      </Svg>
      <Animated.View style={[styles.head, headStyle]} />
      {[0, 1, 2, 3].map((i) => (
        <Corner
          key={i}
          i={i}
          corners={corners}
          scale={dots[i]!}
          outline={outline}
        />
      ))}
      {kind === "auto"
        ? [0, 1, 2, 3].map((i) => (
            <Sparks
              key={i}
              x={from[i * 2]!}
              y={from[i * 2 + 1]!}
              p={sparks[i]!}
            />
          ))
        : null}
    </View>
  );
}

function Corner(props: {
  i: number;
  corners: SharedValue<number[]>;
  scale: SharedValue<number>;
  outline: SharedValue<number>;
}) {
  const { i, corners, scale, outline } = props;
  const style = useAnimatedStyle(() => ({
    opacity: clamp(scale.value) * clamp(outline.value),
    transform: [
      { translateX: corners.value[i * 2]! - 7 },
      { translateY: corners.value[i * 2 + 1]! - 7 },
      { scale: Math.max(0, scale.value) },
    ],
  }));
  return (
    <Animated.View
      style={[
        styles.dot,
        {
          borderColor: GLOW[i]!,
          boxShadow: `0 0 12px ${GLOW[i]!}`,
        },
        style,
      ]}
    />
  );
}

/** A fixed pseudo-random 0–1 per speck and use: looks random, but the
 * same every render (render stays pure, no `Math.random`). */
const jitter = (k: number, salt: number) => {
  const x = Math.sin(k * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

/** A burst of glowing specks from a corner as it pops. */
function Sparks(props: { x: number; y: number; p: SharedValue<number> }) {
  const specks = useMemo(
    () =>
      Array.from({ length: SPARKS }, (_, k) => ({
        a: (k / SPARKS) * Math.PI * 2 + jitter(k, 1) * 0.7,
        d: 18 + jitter(k, 2) * 26,
        s: 2.5 + jitter(k, 3) * 3,
        c: GLOW[Math.floor(jitter(k, 4) * GLOW.length)]!,
      })),
    [],
  );
  return (
    <>
      {specks.map((sp, k) => (
        <Speck key={k} {...sp} x={props.x} y={props.y} p={props.p} />
      ))}
    </>
  );
}

function Speck(props: {
  a: number;
  d: number;
  s: number;
  c: string;
  x: number;
  y: number;
  p: SharedValue<number>;
}) {
  const { a, d, s, x, y, p } = props;
  const style = useAnimatedStyle(() => {
    const t = p.value;
    return {
      opacity: t > 0 && t < 1 ? 1 - t : 0,
      transform: [
        { translateX: x + Math.cos(a) * d * t - s / 2 },
        { translateY: y + Math.sin(a) * d * t + 14 * t * t - s / 2 },
        { scale: 1 - 0.5 * t },
      ],
    };
  });
  return (
    <Animated.View
      style={[
        styles.speck,
        {
          width: s,
          height: s,
          borderRadius: s,
          backgroundColor: props.c,
          boxShadow: `0 0 6px ${props.c}`,
        },
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: "#000" },
  ghost: { position: "absolute", overflow: "hidden" },
  layer: {
    position: "absolute",
    left: 0,
    top: 0,
    overflow: "hidden",
    transformOrigin: "left top",
    backfaceVisibility: "hidden",
  },
  sheen: { position: "absolute", top: 0, bottom: 0, left: 0 },
  head: {
    position: "absolute",
    left: 0,
    top: 0,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: "rgba(255,255,255,0.95)",
    boxShadow: "0 0 14px #ff4fd8, 0 0 28px #a35cff",
  },
  dot: {
    position: "absolute",
    left: 0,
    top: 0,
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2.5,
    backgroundColor: "#fff",
  },
  speck: { position: "absolute", left: 0, top: 0 },
});
