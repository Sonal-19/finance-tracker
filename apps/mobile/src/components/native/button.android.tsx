import { ActivityIndicator, Pressable, StyleSheet, Text } from "react-native";
import { SymbolView } from "@/components/symbol";
import { haptic } from "@/lib/haptics";
import { useColors } from "@/lib/theme";
import { onColor, withAlpha } from "$/lib/utils/theme";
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
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={p.label}
      accessibilityState={{ disabled: off, busy: !!p.busy }}
      disabled={off}
      android_ripple={{
        color: variant === "prominent" ? ink : c.border,
        borderless: !!p.iconOnly,
      }}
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
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: 999,
    overflow: "hidden",
  },
  text: { fontSize: 14, fontWeight: "600", letterSpacing: 0.1 },
});
