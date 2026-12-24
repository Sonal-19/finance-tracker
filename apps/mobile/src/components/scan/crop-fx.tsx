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
  Stop,
} from "react-native-svg";
import { scheduleOnRN } from "react-native-worklets";

import { gradient } from "@/lib/gradient";
import { haptic } from "@/lib/haptics";
import { type CropJob, useScanStore } from "@/lib/scan-store";

import {
  along,
  APath,
  clamp,
  matrixFor,
  outBack,
  perimeter,
  pop,
  quadPath,
  tween,
  wait,
} from "./crop-fx-math";
import { Corner, Sparks } from "./crop-fx-parts";
import { styles } from "./crop-fx-parts.styles";
import { GLOW } from "./geometry";
import { TurnedImage } from "./turned-image";

const revealScanPhoto = () => useScanStore.getState().set({ hidePhoto: false });

export function CropFx() {
  const job = useScanStore((s) => s.job);
  return job ? (
    <Play key={job.id} job={job} onReveal={revealScanPhoto} />
  ) : null;
}

export function CropPlayer(props: { job: CropJob; onReveal: () => void }) {
  return <Play key={props.job.id} {...props} />;
}

function Play({ job, onReveal }: { job: CropJob; onReveal: () => void }) {
  const { kind, ghost } = job;
  const from = useMemo(() => job.from.flat(), [job.from]);
  const to = useMemo(() => job.to.flat(), [job.to]);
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
      await tween(outline, 1.35, 90);
      await tween(outline, 1, 90);
      ghostOp.set(1);
    }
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

  const layerStyle = useAnimatedStyle(() => ({
    opacity: layerOp.value,
    transform: [{ matrix: matrixFor(LW, LH, corners.value) }],
  }));
  const sheenStyle = useAnimatedStyle(() => ({
    opacity: Math.sin(sheen.value * Math.PI),
    transform: [{ translateX: -LW * 0.5 + LW * 1.6 * sheen.value }],
  }));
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
