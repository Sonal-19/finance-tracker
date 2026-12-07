import type { ViewStyle } from "react-native";
import { Keyboard, Pressable, StyleSheet, Text } from "react-native";
import Animated, { type AnimatedStyle } from "react-native-reanimated";
import { ANDROID } from "@/lib/platform";
import { useColors } from "@/lib/theme";
import { onColor } from "$/lib/utils/theme";

/**
 * Rides on top of the keyboard so Save is always in reach (`keyboard.ts`
 * places it). iOS: Done · Save. Android hides the keyboard with Back, so
 * it's just Save, full width, and only while the keyboard is up.
 */
export function SaveBar(props: {
  barStyle: AnimatedStyle<ViewStyle>;
  kbUp: boolean;
  hidden: number;
  canSave: boolean;
  tint: string;
  label: string;
  onSave: () => void;
}) {
  const c = useColors();
  return (
    <Animated.View
      pointerEvents={ANDROID && !props.kbUp ? "none" : "auto"}
      style={[
        styles.bar,
        { backgroundColor: c.card, borderTopColor: c.border },
        props.barStyle,
        ANDROID
          ? props.kbUp
            ? { bottom: props.hidden }
            : { opacity: 0 }
          : null,
      ]}
    >
      {ANDROID ? null : (
        <Pressable hitSlop={10} onPress={() => Keyboard.dismiss()}>
          <Text style={[styles.done, { color: c.primary }]}>Done</Text>
        </Pressable>
      )}
      <Pressable
        onPress={props.onSave}
        disabled={!props.canSave}
        style={[
          styles.save,
          ANDROID && styles.saveWide,
          { backgroundColor: props.tint, opacity: props.canSave ? 1 : 0.45 },
        ]}
      >
        <Text style={[styles.saveText, { color: onColor(props.tint) }]}>
          {props.label}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  done: { fontSize: 17 },
  save: { borderRadius: 999, paddingHorizontal: 20, paddingVertical: 10 },
  saveWide: { flex: 1, alignItems: "center", paddingVertical: 12 },
  saveText: { fontSize: 17, fontWeight: "700" },
});
