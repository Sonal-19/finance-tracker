import { Image } from "expo-image";
import { useMemo } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn, ZoomIn } from "react-native-reanimated";
import { useScanStore } from "@/lib/scan-store";
import { onColor } from "$/lib/utils/theme";
import { GlowRim, Sweep, WordBox } from "./fx";
import { type FieldGroup, unionBox } from "./geometry";

/** The photo with every word it read lit up, and the fields tagged. */
export function ScanPhoto(props: {
  style: object;
  groups: FieldGroup[];
  reduce: boolean;
}) {
  const phase = useScanStore((s) => s.phase);
  const image = useScanStore((s) => s.image);
  const scan = useScanStore((s) => s.scan);
  const { groups, reduce } = props;

  const owner = useMemo(() => {
    const m = new Map<number, string>();
    for (const g of groups) for (const i of g.ids) m.set(i, g.color);
    for (const i of scan?.fields.itemWords ?? [])
      if (!m.has(i)) m.set(i, "rgba(255,255,255,0.55)");
    return m;
  }, [groups, scan]);

  if (!image) return null;
  return (
    <Animated.View style={[styles.wrap, props.style]}>
      <GlowRim
        on={phase === "reading" || phase === "thinking"}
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
          ? scan.words.map((w, i) => (
              <WordBox
                key={`${scan.image.uri}-${i}`}
                box={w.b}
                color={owner.get(i)}
                dim={phase !== "found" && !owner.has(i)}
                delay={reduce ? 0 : w.b[1] * 650}
              />
            ))
          : null}
        {scan && phase !== "reading" && phase !== "error"
          ? groups.map((g) => {
              const b = unionBox(scan, g.ids);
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

const styles = StyleSheet.create({
  wrap: { position: "absolute" },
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
