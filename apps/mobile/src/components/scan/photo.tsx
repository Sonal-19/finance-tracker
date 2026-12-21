import { onColor } from "$/lib/utils/theme";
import { Image } from "expo-image";
import { useEffect, useMemo } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, {
  Easing,
  FadeIn,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
  ZoomIn,
} from "react-native-reanimated";

import { useScanStore } from "@/lib/scan-store";

import { GlowRim, HOP_MS, HOP_STAGGER, Sweep, WordGlow } from "./fx";
import { type FieldGroup, GLOW, unionBox } from "./geometry";

/** The photo with every word it read lit up, and the fields tagged. */
export function ScanPhoto(props: {
  style: object;
  groups: FieldGroup[];
  reduce: boolean;
}) {
  const phase = useScanStore((s) => s.phase);
  const image = useScanStore((s) => s.image);
  const scan = useScanStore((s) => s.scan);
  const cropWords = useScanStore((s) => s.cropWords);
  const hide = useScanStore((s) => s.hidePhoto);
  const upright = useScanStore((s) => s.upright);
  const words = cropWords ?? scan?.words ?? [];
  const { groups, reduce } = props;

  // Turned upright: the photo swings round from how it was taken.
  const spin = useSharedValue(0);
  const size = useSharedValue(1);
  useEffect(() => {
    if (!upright || reduce) return;
    const deg = upright.turns === 3 ? 90 : -upright.turns * 90;
    spin.value = deg;
    size.value = upright.k;
    spin.value = withSpring(0, { damping: 16, stiffness: 120 });
    size.value = withSpring(1, { damping: 16, stiffness: 120 });
  }, [upright, reduce, spin, size]);
  const turnStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${spin.value}deg` }, { scale: size.value }],
  }));

  /** Each field's words: their colour and which field (flight order). */
  const owner = useMemo(() => {
    const m = new Map<number, { color: string; group: number }>();
    groups.forEach((g, group) => {
      for (const i of g.ids) if (!m.has(i)) m.set(i, { color: g.color, group });
    });
    return m;
  }, [groups]);
  const items = useMemo(() => new Set(scan?.fields.itemWords), [scan]);

  // One clock for every word (ms since the words came back): each lights as
  // the reading line passes it, top to bottom with a touch of left-to-right.
  const clock = useSharedValue(0);
  useEffect(() => {
    if (!scan) return;
    clock.value = 0;
    clock.value = reduce
      ? READ_MS
      : withTiming(READ_MS, { duration: READ_MS, easing: Easing.linear });
  }, [scan, reduce, clock]);
  // The words that aren't a field fade back once everything's read.
  const dim = useSharedValue(0);
  const settled = phase !== "reading" && phase !== "found";
  useEffect(() => {
    dim.value = withTiming(settled ? 1 : 0, { duration: 450 });
  }, [settled, dim]);
  // The fields' words hop off the paper, one field after another, just
  // before they fly (useFlights starts those after the card is up).
  const hop = useSharedValue(0);
  useEffect(() => {
    if (phase !== "review" || reduce) return;
    const len = HOP_STAGGER * groups.length + HOP_MS;
    hop.value = 0;
    hop.value = withTiming(len, { duration: len, easing: Easing.linear });
  }, [phase, reduce, groups.length, hop]);

  if (!image) return null;
  return (
    <Animated.View
      style={[styles.wrap, props.style, turnStyle, hide && styles.hidden]}
    >
      <GlowRim
        on={
          phase === "turning" ||
          phase === "reading" ||
          phase === "thinking" ||
          phase === "cropping"
        }
        fast={phase === "thinking"}
        reduce={reduce}
      />
      <View style={styles.photo}>
        <Image
          source={{ uri: image.uri }}
          style={StyleSheet.absoluteFill}
          contentFit="fill"
        />
        {phase === "reading" && !reduce ? <Sweep /> : null}
        {scan && phase !== "error"
          ? words.map((w, i) => (
              <WordGlow
                key={`${scan.image.uri}-${i}`}
                box={w.b}
                hue={GLOW[i % GLOW.length]!}
                color={owner.get(i)?.color}
                group={owner.get(i)?.group ?? -1}
                keep={items.has(i)}
                delay={reduce ? 0 : w.b[1] * 650 + w.b[0] * 90}
                clock={clock}
                dim={dim}
                hop={hop}
              />
            ))
          : null}
        {scan && phase !== "reading" && phase !== "error"
          ? groups.map((g) => {
              const b = unionBox(words, g.ids);
              return b ? (
                <Animated.View
                  key={`${g.key}-${g.ids.join(",")}`}
                  entering={reduce ? FadeIn : ZoomIn.springify().delay(500)}
                  style={[
                    styles.tag,
                    {
                      left: `${b[0] * 100}%`,
                      top: `${b[1] * 100}%`,
                      backgroundColor: g.color,
                    },
                  ]}
                >
                  <Text style={[styles.tagText, { color: onColor(g.color) }]}>
                    {g.label}
                  </Text>
                </Animated.View>
              ) : null;
            })
          : null}
      </View>
    </Animated.View>
  );
}

/** How long the words take to light up, top to bottom. */
const READ_MS = 650 + 90 + 300;

const styles = StyleSheet.create({
  wrap: { position: "absolute" },
  hidden: { opacity: 0 },
  photo: {
    ...StyleSheet.absoluteFill,
    borderRadius: 17,
    overflow: "hidden",
    backgroundColor: "#111",
  },
  tag: {
    position: "absolute",
    marginTop: -22,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  tagText: { fontSize: 11, fontWeight: "800" },
});
