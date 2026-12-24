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

export type NativeButtonProps = {
  label: string;
  onPress: () => void;
  symbol?: SFSymbol;
  variant?: "prominent" | "glass" | "plain";
  destructive?: boolean;
  color?: string;
  ink?: string;
  scheme?: "light" | "dark";
  size?: "small" | "regular" | "large";
  wide?: boolean;
  iconOnly?: boolean;
  disabled?: boolean;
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
