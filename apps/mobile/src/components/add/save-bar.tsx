import { onColor } from "$/lib/utils/theme";
import type { ViewStyle } from "react-native";
import { Keyboard, StyleSheet } from "react-native";
import Animated, { type AnimatedStyle } from "react-native-reanimated";

import { NativeButton } from "@/components/native/button";
import { ANDROID } from "@/lib/platform";
import { useColors } from "@/lib/theme";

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
        <NativeButton
          variant="plain"
          label="Done"
          onPress={() => Keyboard.dismiss()}
        />
      )}
      <NativeButton
        label={props.label}
        color={props.tint}
        ink={onColor(props.tint)}
        size="regular"
        wide={ANDROID}
        disabled={!props.canSave}
        onPress={props.onSave}
        style={ANDROID ? styles.saveWide : undefined}
      />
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
  save: { borderRadius: 999, paddingHorizontal: 20, paddingVertical: 10 },
  saveWide: { flex: 1 },
});
