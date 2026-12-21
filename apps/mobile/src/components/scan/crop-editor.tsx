import { FULL, type Quad, rotateQuad } from "$/lib/utils/crop";
import { useEffect, useState } from "react";
import {
  type LayoutRectangle,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import Animated, {
  FadeIn,
  FadeOut,
  useAnimatedProps,
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, Path } from "react-native-svg";
import { scheduleOnRN } from "react-native-worklets";

import { NativeButton } from "@/components/native/button";
import { SymbolView, type SymbolViewProps } from "@/components/symbol";
import { haptic } from "@/lib/haptics";
import { useRipple } from "@/lib/press";
import { useColors } from "@/lib/theme";

import type { ReceiptImage } from "../../../modules/ft-native";
import type { Rect } from "./geometry";
import { TurnedImage } from "./turned-image";
import type { CropView } from "./use-crop";

const APath = Animated.createAnimatedComponent(Path);
const ACircle = Animated.createAnimatedComponent(Circle);
const LOUPE = 112;
const ZOOM = 3;
/** How near (points) a touch must be to grab a corner or an edge. */
const GRAB = 44;
/** Smallest square (points) in `square` mode. */
const MIN_SIDE = 64;
/** `active` while the square is dragged by its inside. */
const MOVE = 8;

const flat = (q: Quad) => q.flat();
const unflat = (v: number[]): Quad => [
  [v[0]!, v[1]!],
  [v[2]!, v[3]!],
  [v[4]!, v[5]!],
  [v[6]!, v[7]!],
];

function convex(v: number[]) {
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

/** The point the loupe looks at: the dragged corner, or the edge's middle. */
function focus(v: number[], active: number) {
  "worklet";
  if (active < 4) return [v[active * 2]!, v[active * 2 + 1]!];
  const i = active - 4;
  const j = (i + 1) % 4;
  return [(v[i * 2]! + v[j * 2]!) / 2, (v[i * 2 + 1]! + v[j * 2 + 1]!) / 2];
}

/** The biggest square that fits, centred, as a quad on a `fw`×`fh` frame. */
function centredSquare(fw: number, fh: number, k = 0.9): Quad {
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

/** The biggest square inside a quad's box, as a quad. */
function squared(v: number[], fw: number, fh: number): Quad {
  const xs = [v[0]!, v[2]!, v[4]!, v[6]!].map((x) => x * fw);
  const ys = [v[1]!, v[3]!, v[5]!, v[7]!].map((y) => y * fh);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  const side = Math.min(Math.max(...xs) - x, Math.max(...ys) - y);
  return unflat(squareQuad(x, y, side, fw, fh));
}

/** A square's quad (TL, TR, BR, BL) from its top-left and side, in points. */
function squareQuad(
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

/**
 * A point `k` of the way from `a` to `b`. Its own worklet: inside the grid's
 * worklet it captured nothing, so the React Compiler hoisted it out of the
 * worklet and the UI thread couldn't call it (crash on opening the editor).
 */
function lerp(a: number[], b: number[], k: number) {
  "worklet";
  return [a[0]! + (b[0]! - a[0]!) * k, a[1]! + (b[1]! - a[1]!) * k];
}

/**
 * Drag the four corners (or an edge) onto the bill's edges, turn it, then
 * the photo is flattened to that shape on the device. Opened from "Crop" /
 * "Adjust" on the scanned photo; starts from the crop in place, else the
 * best guess, else the whole photo.
 */
export function CropEditor(props: {
  original: ReceiptImage;
  initial: { quad: Quad; turns: number } | null;
  /** the best guess on the unturned photo */
  auto: Quad | null;
  onCancel: () => void;
  onApply: (crop: { quad: Quad; turns: number }, view: CropView) => void;
  /** A 1:1 square instead of four free corners (avatars): drag inside to
   * move it, a corner to resize; a circle shows what the avatar keeps. */
  square?: boolean;
}) {
  const square = !!props.square;
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { original } = props;
  const [turns, setTurns] = useState(props.initial?.turns ?? 0);
  const [area, setArea] = useState<LayoutRectangle | null>(null);
  const [busy, setBusy] = useState(false);
  const q = useSharedValue<number[]>(
    flat(props.initial?.quad ?? props.auto ?? FULL),
  );
  const active = useSharedValue(-1);
  /** 0 → 1 while a handle is held (loupe, grid, handle growth). */
  const held = useSharedValue(0);
  /** Animating to Auto / Whole photo: from `src` to `goal`, `tq` 0 → 1. */
  const tq = useSharedValue(1);
  const src = useSharedValue<number[]>([]);
  const goal = useSharedValue<number[]>([]);
  useAnimatedReaction(
    () => tq.value,
    (v) => {
      if (goal.value.length !== 8 || src.value.length !== 8) return;
      const e = 1 - (1 - v) ** 3;
      q.set(goal.value.map((g, i) => src.value[i]! + (g - src.value[i]!) * e));
      if (v >= 1) goal.set([]);
    },
  );
  const start = useSharedValue<number[]>([]);

  const odd = turns % 2 === 1;
  const iw = odd ? original.height : original.width;
  const ih = odd ? original.width : original.height;
  // The photo fitted into the middle, inside the screen's coordinates.
  const frame: Rect | null = area
    ? (() => {
        const pad = 24;
        const s = Math.min(
          (area.width - pad * 2) / iw,
          (area.height - pad * 2) / ih,
        );
        const w = iw * s;
        const h = ih * s;
        return {
          x: area.x + (area.width - w) / 2,
          y: area.y + (area.height - h) / 2,
          w,
          h,
        };
      })()
    : null;
  const fx = frame ? frame.x - (area?.x ?? 0) : 0;
  const fy = frame ? frame.y - (area?.y ?? 0) : 0;
  const fw = frame?.w ?? 1;
  const fh = frame?.h ?? 1;
  // The square starts once the photo's on-screen size is known.
  // (again after a turn, which changes its shape).
  useEffect(() => {
    if (square && frame) q.set(flat(centredSquare(fw, fh)));
  }, [square, fw, fh]); // eslint-disable-line react-hooks/exhaustive-deps

  const grab = () => haptic("select");
  const pan = usePanGesture({
    minDistance: 1,
    onBegin: (e) => {
      "worklet";
      const v = q.value;
      let best = -1;
      let bestD = GRAB;
      if (square) {
        for (let i = 0; i < 4; i++) {
          const d = Math.hypot(
            e.x - fx - v[i * 2]! * fw,
            e.y - fy - v[i * 2 + 1]! * fh,
          );
          if (d < bestD) {
            bestD = d;
            best = i;
          }
        }
        const px = e.x - fx;
        const py = e.y - fy;
        if (
          best < 0 &&
          px > v[0]! * fw &&
          px < v[4]! * fw &&
          py > v[1]! * fh &&
          py < v[5]! * fh
        )
          best = MOVE;
        active.set(best);
        start.set([...v]);
        if (best >= 0) {
          held.set(withTiming(1, { duration: 140 }));
          scheduleOnRN(grab);
        }
        return;
      }
      for (let i = 0; i < 4; i++) {
        const d = Math.hypot(
          e.x - fx - v[i * 2]! * fw,
          e.y - fy - v[i * 2 + 1]! * fh,
        );
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      }
      if (best < 0)
        for (let i = 0; i < 4; i++) {
          const j = (i + 1) % 4;
          const mx = ((v[i * 2]! + v[j * 2]!) / 2) * fw + fx;
          const my = ((v[i * 2 + 1]! + v[j * 2 + 1]!) / 2) * fh + fy;
          const d = Math.hypot(e.x - mx, e.y - my);
          if (d < bestD) {
            bestD = d;
            best = 4 + i;
          }
        }
      active.set(best);
      start.set([...v]);
      if (best >= 0) {
        held.set(withTiming(1, { duration: 140 }));
        scheduleOnRN(grab);
      }
    },
    onUpdate: (e) => {
      "worklet";
      const a = active.value;
      if (a < 0) return;
      if (square) {
        const b = start.value;
        const x0 = b[0]! * fw;
        const y0 = b[1]! * fh;
        const x1 = b[4]! * fw;
        const y1 = b[5]! * fh;
        if (a === MOVE) {
          const side = x1 - x0;
          const x = Math.min(fw - side, Math.max(0, x0 + e.translationX));
          const y = Math.min(fh - side, Math.max(0, y0 + e.translationY));
          q.set(squareQuad(x, y, side, fw, fh));
          return;
        }
        // The opposite corner stays put; the side follows the finger.
        const cx = a === 1 || a === 2 ? x1 : x0;
        const cy = a >= 2 ? y1 : y0;
        const ox = cx === x1 ? x0 : x1;
        const oy = cy === y1 ? y0 : y1;
        const sx = cx > ox ? 1 : -1;
        const sy = cy > oy ? 1 : -1;
        const px = cx + e.translationX;
        const py = cy + e.translationY;
        const most = Math.min(sx > 0 ? fw - ox : ox, sy > 0 ? fh - oy : oy);
        const side = Math.min(
          most,
          Math.max(MIN_SIDE, sx * (px - ox), sy * (py - oy)),
        );
        q.set(
          squareQuad(
            sx > 0 ? ox : ox - side,
            sy > 0 ? oy : oy - side,
            side,
            fw,
            fh,
          ),
        );
        return;
      }
      const dx = e.translationX / fw;
      const dy = e.translationY / fh;
      const moved = [...start.value];
      const shift = (k: number) => {
        moved[k * 2] = Math.min(1, Math.max(0, start.value[k * 2]! + dx));
        moved[k * 2 + 1] = Math.min(
          1,
          Math.max(0, start.value[k * 2 + 1]! + dy),
        );
      };
      if (a < 4) shift(a);
      else {
        shift(a - 4);
        shift((a - 3) % 4);
      }
      // A corner can't cross over: the shape stays a proper four-sided one.
      if (convex(moved)) q.set(moved);
    },
    onFinalize: () => {
      "worklet";
      held.set(
        withTiming(0, { duration: 140 }, (done) => {
          if (done) active.set(-1);
        }),
      );
    },
  });

  const set = (quad: Quad) => {
    haptic("select");
    src.set([...q.value]);
    goal.set(flat(quad));
    tq.set(0);
    tq.set(withTiming(1, { duration: 320 }));
  };
  const rotate = () => {
    haptic("tap");
    if (square) {
      // The frame changes shape; the effect above re-centres the square.
      setTurns((t) => (t + 1) % 4);
      return;
    }
    q.set(flat(rotateQuad(unflat(q.value), 1)));
    setTurns((t) => (t + 1) % 4);
  };
  const apply = () => {
    if (!frame || busy) return;
    setBusy(true);
    haptic("medium");
    // A square that hadn't been placed yet (Done in the first frame) is
    // squared up here, so an avatar is always 1:1.
    const quad = square ? squared(q.value, fw, fh) : unflat(q.value);
    props.onApply(
      { quad, turns },
      {
        rect: frame,
        corners: quad.map(([x, y]) => [
          frame.x + x * frame.w,
          frame.y + y * frame.h,
        ]),
      },
    );
  };

  // ── drawing ───────────────────────────────────────────────────────────
  const dimProps = useAnimatedProps(() => {
    const v = q.value.map((n, i) => n * (i % 2 ? fh : fw));
    return {
      d: `M0 0 H${fw} V${fh} H0 Z M${v[0]} ${v[1]} L${v[2]} ${v[3]} L${v[4]} ${v[5]} L${v[6]} ${v[7]} Z`,
    };
  });
  const lineProps = useAnimatedProps(() => {
    const v = q.value.map((n, i) => n * (i % 2 ? fh : fw));
    return {
      d: `M${v[0]} ${v[1]} L${v[2]} ${v[3]} L${v[4]} ${v[5]} L${v[6]} ${v[7]} Z`,
    };
  });
  // What an avatar keeps: the circle inside the square.
  const ringProps = useAnimatedProps(() => {
    const r = square ? ((q.value[4]! - q.value[0]!) * fw) / 2 : 0;
    return { cx: q.value[0]! * fw + r, cy: q.value[1]! * fh + r, r };
  });
  // Thirds, warped with the shape, while dragging.
  const gridProps = useAnimatedProps(() => {
    const v = q.value.map((n, i) => n * (i % 2 ? fh : fw));
    const P = (i: number) => [v[i * 2]!, v[i * 2 + 1]!];
    let d = "";
    for (const k of [1 / 3, 2 / 3]) {
      const a = lerp(P(0), P(1), k);
      const b = lerp(P(3), P(2), k);
      const l = lerp(P(0), P(3), k);
      const r = lerp(P(1), P(2), k);
      d += `M${a[0]} ${a[1]} L${b[0]} ${b[1]} M${l[0]} ${l[1]} L${r[0]} ${r[1]} `;
    }
    return {
      d,
      strokeOpacity: 0.5 * held.value,
    };
  });
  const loupeStyle = useAnimatedStyle(() => {
    if (square) return { opacity: 0 };
    const on = active.value >= 0;
    const [x] = on ? focus(q.value, active.value) : [0.5, 0.5];
    return {
      opacity: held.value,
      transform: [{ scale: 0.6 + 0.4 * held.value }],
      left: x! < 0.5 ? (area?.width ?? 0) - LOUPE - 16 : 16,
    };
  });
  const loupeInner = useAnimatedStyle(() => {
    if (square) return {};
    const [x, y] =
      active.value >= 0 ? focus(q.value, active.value) : [0.5, 0.5];
    return {
      transform: [
        { translateX: LOUPE / 2 - x! * fw * ZOOM },
        { translateY: LOUPE / 2 - y! * fh * ZOOM },
      ],
    };
  });

  return (
    <Animated.View
      entering={FadeIn.duration(220)}
      exiting={FadeOut.duration(160)}
      style={styles.root}
      accessibilityViewIsModal
    >
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <View style={styles.titles}>
          <Text style={styles.title}>
            {square ? "Move and scale" : "Crop the photo"}
          </Text>
          <Text style={styles.hint} numberOfLines={1}>
            {square
              ? "Drag the photo's square, or a corner to resize."
              : "Drag the corners onto the bill's edges."}
          </Text>
        </View>
        <NativeButton
          label="Close without cropping"
          symbol="xmark"
          iconOnly
          variant="glass"
          scheme="dark"
          color="white"
          onPress={props.onCancel}
        />
      </View>

      <View
        style={styles.middle}
        onLayout={(e) => setArea(e.nativeEvent.layout)}
      >
        {frame ? (
          <GestureDetector gesture={pan}>
            <View style={StyleSheet.absoluteFill}>
              <View
                key={turns}
                style={{
                  position: "absolute",
                  left: fx,
                  top: fy,
                  width: fw,
                  height: fh,
                }}
              >
                <TurnedImage
                  uri={original.uri}
                  turns={turns}
                  width={fw}
                  height={fh}
                />
                <Svg style={StyleSheet.absoluteFill} pointerEvents="none">
                  <APath
                    animatedProps={dimProps}
                    fill="rgba(0,0,0,0.58)"
                    fillRule="evenodd"
                  />
                  <APath
                    animatedProps={gridProps}
                    stroke="#fff"
                    strokeWidth={1}
                    fill="none"
                  />
                  <ACircle
                    animatedProps={ringProps}
                    stroke="rgba(255,255,255,0.8)"
                    strokeWidth={1.5}
                    fill="none"
                  />
                  <APath
                    animatedProps={lineProps}
                    stroke="#fff"
                    strokeWidth={2}
                    strokeLinejoin="round"
                    fill="none"
                  />
                </Svg>
                {(square ? [] : [0, 1, 2, 3]).map((i) => (
                  <Edge
                    key={`e${i}`}
                    i={i}
                    q={q}
                    active={active}
                    held={held}
                    fw={fw}
                    fh={fh}
                  />
                ))}
                {[0, 1, 2, 3].map((i) => (
                  <Handle
                    key={`c${i}`}
                    i={i}
                    q={q}
                    active={active}
                    held={held}
                    fw={fw}
                    fh={fh}
                    color={c.primary}
                  />
                ))}
              </View>
              <Animated.View
                style={[styles.loupe, loupeStyle]}
                pointerEvents="none"
              >
                <Animated.View style={loupeInner}>
                  <TurnedImage
                    uri={original.uri}
                    turns={turns}
                    width={fw * ZOOM}
                    height={fh * ZOOM}
                  />
                </Animated.View>
                <View style={[styles.crossH, { backgroundColor: c.primary }]} />
                <View style={[styles.crossV, { backgroundColor: c.primary }]} />
              </Animated.View>
            </View>
          </GestureDetector>
        ) : null}
      </View>

      <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
        <View style={styles.tools}>
          {square ? (
            <Tool
              icon="arrow.up.left.and.arrow.down.right"
              label="Biggest"
              onPress={() => set(centredSquare(fw, fh, 1))}
            />
          ) : (
            <>
              <Tool
                icon="wand.and.stars"
                label="Auto"
                disabled={!props.auto}
                onPress={() => props.auto && set(rotateQuad(props.auto, turns))}
              />
              <Tool
                icon="arrow.up.left.and.arrow.down.right"
                label="Whole photo"
                onPress={() => set(FULL)}
              />
            </>
          )}
          <Tool icon="rotate.right" label="Rotate" onPress={rotate} />
        </View>
        <View style={styles.buttons}>
          <NativeButton
            wide
            variant="glass"
            scheme="dark"
            color="white"
            label="Cancel"
            onPress={props.onCancel}
            style={styles.btn}
          />
          <NativeButton
            wide
            label="Done"
            busy={busy}
            disabled={!frame}
            onPress={apply}
            style={styles.btn}
          />
        </View>
      </View>
    </Animated.View>
  );
}

function Handle(props: {
  i: number;
  q: { value: number[] };
  active: { value: number };
  held: { value: number };
  fw: number;
  fh: number;
  color: string;
}) {
  const { i, q, active, held, fw, fh } = props;
  const style = useAnimatedStyle(() => ({
    transform: [
      { translateX: q.value[i * 2]! * fw - 11 },
      { translateY: q.value[i * 2 + 1]! * fh - 11 },
      {
        scale: active.value === i ? 1 + 0.35 * held.value : 1,
      },
    ],
  }));
  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.handle, { backgroundColor: props.color }, style]}
    />
  );
}

function Edge(props: {
  i: number;
  q: { value: number[] };
  active: { value: number };
  held: { value: number };
  fw: number;
  fh: number;
}) {
  const { i, q, active, held, fw, fh } = props;
  const j = (i + 1) % 4;
  const style = useAnimatedStyle(() => {
    const x1 = q.value[i * 2]! * fw;
    const y1 = q.value[i * 2 + 1]! * fh;
    const x2 = q.value[j * 2]! * fw;
    const y2 = q.value[j * 2 + 1]! * fh;
    const angle = Math.atan2(y2 - y1, x2 - x1);
    return {
      transform: [
        { translateX: (x1 + x2) / 2 - 13 },
        { translateY: (y1 + y2) / 2 - 3 },
        { rotate: `${angle}rad` },
        {
          scale: active.value === 4 + i ? 1 + 0.3 * held.value : 1,
        },
      ],
    };
  });
  return <Animated.View pointerEvents="none" style={[styles.edge, style]} />;
}

function Tool(props: {
  icon: SymbolViewProps["name"];
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  const lightIconRipple = useRipple({
    color: "rgba(255,255,255,0.24)",
    borderless: true,
  });
  return (
    <Pressable
      android_ripple={lightIconRipple}
      onPress={props.onPress}
      disabled={props.disabled}
      accessibilityRole="button"
      accessibilityLabel={props.label}
      style={({ pressed }) => [
        styles.tool,
        {
          opacity: props.disabled
            ? 0.35
            : pressed && !lightIconRipple
              ? 0.6
              : 1,
        },
      ]}
    >
      <SymbolView name={props.icon} size={20} tintColor="#fff" />
      <Text style={styles.toolText}>{props.label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { ...StyleSheet.absoluteFill, backgroundColor: "#0a0a0a", zIndex: 20 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingBottom: 8,
    gap: 12,
  },
  titles: { flex: 1, minWidth: 0 },
  title: { color: "#fff", fontSize: 17, fontWeight: "700" },
  hint: { color: "rgba(255,255,255,0.6)", fontSize: 13, marginTop: 2 },
  middle: { flex: 1 },
  handle: {
    position: "absolute",
    left: 0,
    top: 0,
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2.5,
    borderColor: "#fff",
    boxShadow: "0 2px 8px rgba(0,0,0,0.5)",
  },
  edge: {
    position: "absolute",
    left: 0,
    top: 0,
    width: 26,
    height: 6,
    borderRadius: 3,
    backgroundColor: "#fff",
    boxShadow: "0 1px 4px rgba(0,0,0,0.5)",
  },
  loupe: {
    position: "absolute",
    top: 8,
    width: LOUPE,
    height: LOUPE,
    borderRadius: LOUPE / 2,
    overflow: "hidden",
    borderWidth: 2,
    borderColor: "#fff",
    backgroundColor: "#000",
  },
  crossH: {
    position: "absolute",
    left: LOUPE / 2 - 10,
    top: LOUPE / 2 - 0.5,
    width: 20,
    height: 1,
  },
  crossV: {
    position: "absolute",
    left: LOUPE / 2 - 0.5,
    top: LOUPE / 2 - 10,
    width: 1,
    height: 20,
  },
  footer: { paddingHorizontal: 16, gap: 12 },
  tools: { flexDirection: "row", justifyContent: "center", gap: 8 },
  tool: { width: 92, alignItems: "center", gap: 5, paddingVertical: 8 },
  toolText: { color: "rgba(255,255,255,0.8)", fontSize: 12, fontWeight: "500" },
  buttons: { flexDirection: "row", gap: 10 },
  btn: { flex: 1 },
});
