import { Button, Host, Label, ProgressView, ZStack } from "@expo/ui/swift-ui";
import {
  buttonBorderShape,
  buttonStyle,
  controlSize,
  disabled,
  font,
  foregroundStyle,
  frame,
  labelStyle,
  opacity,
  tint,
} from "@expo/ui/swift-ui/modifiers";
import { isLiquidGlassAvailable } from "expo-glass-effect";
import type { SFSymbol } from "expo-symbols";
import type { StyleProp, ViewStyle } from "react-native";

import { IN_SCROLL } from "@/components/native/in-scroll";
import { haptic } from "@/lib/haptics";
import { useColors } from "@/lib/theme";

/**
 * The app's one button. A SwiftUI `Button` on iOS (Liquid Glass on iOS 26,
 * bordered before), a Material 3 button on Android (`button.android.tsx`),
 * so the system draws, sizes, highlights and reads it out. Same props on both.
 *
 * - `prominent`: the screen's main action, filled in `color`.
 * - `glass`: a secondary action (tonal on Android, glass on iOS 26).
 * - `plain`: text only, like a nav-bar or alert button.
 */
export type NativeButtonProps = {
  label: string;
  onPress: () => void;
  symbol?: SFSymbol;
  variant?: "prominent" | "glass" | "plain";
  /** Red, and read out as destructive. */
  destructive?: boolean;
  /** Tint; defaults to the app's accent (the host's). */
  color?: string;
  /** Label colour, when the tint alone can't decide it (a white fill). */
  ink?: string;
  /** Draw as on a light / dark background (e.g. over a coloured hero). */
  scheme?: "light" | "dark";
  size?: "small" | "regular" | "large";
  /** Stretch to the width it's given. */
  wide?: boolean;
  /** Only the icon; `label` is still spoken. */
  iconOnly?: boolean;
  disabled?: boolean;
  /** Shows a spinner and ignores taps. */
  busy?: boolean;
  style?: StyleProp<ViewStyle>;
};

const glass = isLiquidGlassAvailable();

const STYLE = {
  prominent: glass ? "glassProminent" : "borderedProminent",
  glass: glass ? "glass" : "bordered",
  plain: "borderless",
} as const;

const SIZE = { small: "small", regular: "regular", large: "large" } as const;

export function NativeButton(p: NativeButtonProps) {
  const c = useColors();
  const variant = p.variant ?? "prominent";
  // The app's accent, not the system blue; destructive keeps the system red.
  const color = p.color ?? (p.destructive ? undefined : c.primary);
  const ink =
    p.ink ??
    (variant === "prominent" && !p.color && !p.destructive
      ? c.onPrimary
      : undefined);
  const size = p.size ?? (variant === "plain" ? "regular" : "large");
  const fill = p.wide ? [frame({ maxWidth: Number.POSITIVE_INFINITY })] : [];
  const text = [
    ...(ink ? [foregroundStyle({ type: "color", color: ink })] : []),
    font({
      size: size === "small" ? 15 : 17,
      weight: variant === "plain" ? "regular" : "semibold",
    }),
    ...fill,
  ];
  const label = (extra: typeof text = []) =>
    p.symbol ? (
      <Label
        title={p.label}
        systemImage={p.symbol}
        modifiers={[
          ...text,
          ...(p.iconOnly ? [labelStyle("iconOnly")] : []),
          ...extra,
        ]}
      />
    ) : (
      <Label
        title={p.label}
        modifiers={[...text, labelStyle("titleOnly"), ...extra]}
      />
    );
  // Busy: the spinner over the label kept in place but invisible, so the
  // button keeps its size. The spinner takes the label's colour: left to
  // inherit the tint, it was the button's own fill and could not be seen.
  const content = p.busy ? (
    <ZStack modifiers={fill}>
      {label([opacity(0)])}
      <ProgressView
        modifiers={[controlSize("regular"), tint(ink ?? color ?? c.foreground)]}
      />
    </ZStack>
  ) : (
    label()
  );
  return (
    <Host
      {...IN_SCROLL}
      matchContents={p.wide ? { vertical: true } : true}
      style={p.style}
    >
      <Button
        role={p.destructive ? "destructive" : "default"}
        onPress={() => {
          if (p.busy) return;
          haptic(variant === "prominent" ? "medium" : "tap");
          p.onPress();
        }}
        modifiers={[
          buttonStyle(STYLE[variant]),
          ...(p.iconOnly ? [buttonBorderShape("circle")] : []),
          controlSize(SIZE[size]),
          ...(color ? [tint(color)] : []),
          disabled(!!p.disabled),
        ]}
      >
        {content}
      </Button>
    </Host>
  );
}
