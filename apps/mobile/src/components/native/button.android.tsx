import { onColor, withAlpha } from "$/lib/utils/theme";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { SymbolView } from "@/components/symbol";
import { haptic } from "@/lib/haptics";
import { useColors } from "@/lib/theme";

import type { NativeButtonProps } from "./button";

/** Material 3 Filled / Tonal / Text button, with the same props as iOS. */
export function NativeButton(p: NativeButtonProps) {
  const c = useColors();
  const variant = p.variant ?? "prominent";
  const tone = p.destructive ? c.destructive : (p.color ?? c.primary);
  const ink =
    p.ink ??
    (variant === "prominent"
      ? p.destructive
        ? c.onDestructive
        : p.color
          ? onColor(p.color)
          : c.onPrimary
      : p.scheme === "dark"
        ? "white"
        : tone);
  const off = !!p.disabled || !!p.busy;
  // Material 3 disabled: an onSurface 12% container and 38% content, so a
  // disabled button reads as off rather than as a faded accent.
  const dead = !!p.disabled && !p.busy;
  const label = dead ? withAlpha(c.foreground, 0.38) : ink;
  const height = p.size === "small" ? 36 : p.size === "regular" ? 40 : 48;
  const ripple =
    variant === "prominent"
      ? ink.startsWith("#")
        ? withAlpha(ink, 0.2)
        : "rgba(255,255,255,0.2)"
      : withAlpha(c.foreground, 0.12);
  // The fill and the rounded clip live on the outer view; the ripple on the
  // Pressable inside it. A Pressable's own ripple replaces its background
  // (a borderless one left filled ✕ / ✓ circles as a bare icon) and isn't
  // clipped by its own corners (a square flash on a round button); a
  // parent with `overflow: "hidden"` clips it to the pill.
  return (
    <View
      style={[
        styles.shape,
        {
          alignSelf: p.wide ? "stretch" : "flex-start",
          backgroundColor:
            variant === "plain"
              ? "transparent"
              : dead
                ? withAlpha(c.foreground, 0.12)
                : variant === "prominent"
                  ? tone
                  : p.scheme === "dark"
                    ? "rgba(255,255,255,0.16)"
                    : c.surface,
        },
        p.style,
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={p.label}
        accessibilityState={{ disabled: off, busy: !!p.busy }}
        disabled={off}
        // Material's pressed state layer: the content colour at a fifth on
        // a filled button, onSurface at 12% otherwise.
        android_ripple={{ color: ripple }}
        onPress={() => {
          haptic(variant === "prominent" ? "medium" : "tap");
          p.onPress();
        }}
        style={[
          styles.button,
          {
            height,
            minWidth: p.iconOnly ? height : undefined,
            paddingHorizontal: p.iconOnly ? 0 : variant === "plain" ? 12 : 24,
          },
        ]}
      >
        {p.busy ? (
          <ActivityIndicator color={ink} />
        ) : (
          <>
            {p.symbol ? (
              <SymbolView name={p.symbol} size={18} tintColor={label} />
            ) : null}
            {p.iconOnly ? null : (
              <Text style={[styles.text, { color: label }]}>{p.label}</Text>
            )}
          </>
        )}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  shape: { borderRadius: 999, overflow: "hidden" },
  button: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  text: { fontSize: 14, fontWeight: "600", letterSpacing: 0.1 },
});
