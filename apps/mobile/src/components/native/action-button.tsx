import { Button, Host, Label } from "@expo/ui/swift-ui";
import {
  buttonStyle,
  controlSize,
  font,
  frame,
  tint,
} from "@expo/ui/swift-ui/modifiers";
import { isLiquidGlassAvailable } from "expo-glass-effect";
import type { SFSymbol } from "expo-symbols";
import type { StyleProp, ViewStyle } from "react-native";

import { haptic } from "@/lib/haptics";

/**
 * A full-width button with an icon and a label, tinted in `color`: a SwiftUI
 * Button on iOS (Liquid Glass on iOS 26, bordered before), a tonal card
 * button on Android (`action-button.android.tsx`). Same props on both.
 */
export type ActionButtonProps = {
  label: string;
  symbol: SFSymbol;
  color: string;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
};

const glass = isLiquidGlassAvailable();

export function ActionButton(p: ActionButtonProps) {
  return (
    <Host style={[{ flex: 1, height: 56 }, p.style]}>
      <Button
        onPress={() => {
          haptic("medium");
          p.onPress();
        }}
        modifiers={[
          buttonStyle(glass ? "glass" : "bordered"),
          controlSize("extraLarge"),
          tint(p.color),
        ]}
      >
        {/* The frame goes on the label: the glass is drawn around it, so a
            frame on the Button alone left a capsule hugging the text. */}
        <Label
          title={p.label}
          systemImage={p.symbol}
          modifiers={[
            font({ size: 17, weight: "semibold" }),
            frame({ maxWidth: Number.POSITIVE_INFINITY }),
          ]}
        />
      </Button>
    </Host>
  );
}
