import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";

import { SymbolView, type SymbolViewProps } from "@/components/symbol";
import { haptic } from "@/lib/haptics";
import { rippleClip, useRipple } from "@/lib/press";
import { useScanStore } from "@/lib/scan-store";

import type { Rect } from "./geometry";

/** Under the scanned photo: what was cropped, and the crop tools. */
export function CropBar(props: {
  photo: Rect;
  onEdit: () => void;
  onUndo: () => void;
  onReadAgain: () => void;
}) {
  const crop = useScanStore((s) => s.crop);
  const failed = useScanStore((s) => s.cropFailed);
  const busy = useScanStore((s) => !!s.job || s.editing);
  if (busy) return null;
  const { photo } = props;
  return (
    <Animated.View
      entering={FadeIn.duration(260).delay(200)}
      exiting={FadeOut.duration(120)}
      style={[
        styles.wrap,
        { left: photo.x, width: photo.w, top: photo.y + photo.h - 52 },
      ]}
      pointerEvents="box-none"
    >
      <View style={styles.bar}>
        {crop ? (
          <Text style={styles.note}>
            {crop.auto ? "Auto-cropped" : "Cropped"}
          </Text>
        ) : null}
        {failed ? <Text style={styles.failed}>Couldn't crop</Text> : null}
        <Chip
          icon="crop"
          label={crop ? "Adjust" : "Crop"}
          onPress={props.onEdit}
        />
        {crop ? (
          <Chip
            icon="arrow.uturn.backward"
            label="Undo"
            onPress={props.onUndo}
          />
        ) : null}
        {crop && !crop.auto ? (
          <Chip
            icon="text.viewfinder"
            label="Read again"
            onPress={props.onReadAgain}
          />
        ) : null}
      </View>
    </Animated.View>
  );
}

function Chip(props: {
  icon: SymbolViewProps["name"];
  label: string;
  onPress: () => void;
}) {
  const lightRipple = useRipple({ color: "rgba(255,255,255,0.24)" });
  return (
    <Pressable
      android_ripple={lightRipple}
      hitSlop={6}
      onPress={() => {
        haptic("tap");
        props.onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={props.label}
      style={({ pressed }) => [
        rippleClip,
        styles.chip,
        pressed &&
          !lightRipple &&
          !lightRipple && { backgroundColor: "rgba(255,255,255,0.18)" },
      ]}
    >
      <SymbolView
        name={props.icon}
        size={13}
        tintColor="#fff"
        weight="semibold"
      />
      <Text style={styles.chipText}>{props.label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { position: "absolute", alignItems: "center", zIndex: 4 },
  bar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    padding: 4,
    borderRadius: 999,
    backgroundColor: "rgba(0,0,0,0.72)",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255,255,255,0.18)",
  },
  note: {
    color: "rgba(255,255,255,0.7)",
    fontSize: 12,
    paddingHorizontal: 8,
  },
  failed: { color: "#ff8a80", fontSize: 12, paddingHorizontal: 8 },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 999,
  },
  chipText: { color: "#fff", fontSize: 13, fontWeight: "600" },
});
