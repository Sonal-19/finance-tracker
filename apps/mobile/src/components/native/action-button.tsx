import { Button, Host, Image, Label, Text, VStack } from "@expo/ui/swift-ui";
import {
  buttonBorderShape,
  buttonStyle,
  controlSize,
  font,
  frame,
  tint,
} from "@expo/ui/swift-ui/modifiers";
import { isLiquidGlassAvailable } from "expo-glass-effect";
import type { SFSymbol } from "expo-symbols";
import type { StyleProp, ViewStyle } from "react-native";

import { IN_SCROLL } from "@/components/native/in-scroll";
import { haptic } from "@/lib/haptics";

/**
 * A full-width button with an icon and a label, tinted in `color`: a SwiftUI
 * Button on iOS (Liquid Glass on iOS 26, bordered before), a tonal card
 * button on Android (`action-button.android.tsx`). Same props on both.
 * `stacked` puts the icon over the label in a taller tile, for three or more
 * side by side.
 */
export type ActionButtonProps = {
  label: string;
  symbol: SFSymbol;
  color: string;
  onPress: () => void;
  stacked?: boolean;
  style?: StyleProp<ViewStyle>;
};

const glass = isLiquidGlassAvailable();

export function ActionButton(p: ActionButtonProps) {
  return (
    <Host
      {...IN_SCROLL}
      style={[{ flex: 1, height: p.stacked ? 68 : 56 }, p.style]}
    >
      <Button
        onPress={() => {
          haptic("medium");
          p.onPress();
        }}
        modifiers={[
          buttonStyle(glass ? "glass" : "bordered"),
          // Extra large pads the tile past its own height, over what follows.
          controlSize(p.stacked ? "regular" : "extraLarge"),
          tint(p.color),
          ...(p.stacked ? [buttonBorderShape("roundedRectangle", 22)] : []),
        ]}
      >
        {/* The frame goes on the label: the glass is drawn around it, so a
            frame on the Button alone left a capsule hugging the text. */}
        {p.stacked ? (
          <VStack
            spacing={4}
            modifiers={[
              frame({
                maxWidth: Number.POSITIVE_INFINITY,
                maxHeight: Number.POSITIVE_INFINITY,
              }),
            ]}
          >
            {/* One height for every symbol, or the tiles differ. */}
            <Image
              systemName={p.symbol}
              size={22}
              modifiers={[frame({ height: 24 })]}
            />
            <Text modifiers={[font({ size: 15, weight: "semibold" })]}>
              {p.label}
            </Text>
          </VStack>
        ) : (
          <Label
            title={p.label}
            systemImage={p.symbol}
            modifiers={[
              font({ size: 17, weight: "semibold" }),
              frame({ maxWidth: Number.POSITIVE_INFINITY }),
            ]}
          />
        )}
      </Button>
    </Host>
  );
}
