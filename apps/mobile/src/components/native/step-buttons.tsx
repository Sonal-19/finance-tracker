import { Button, Host, HStack } from "@expo/ui/swift-ui";
import {
  buttonBorderShape,
  buttonStyle,
  controlSize,
  disabled,
  labelStyle,
  tint,
} from "@expo/ui/swift-ui/modifiers";
import { isLiquidGlassAvailable } from "expo-glass-effect";
import type { ColorValue, StyleProp, ViewStyle } from "react-native";

import { IN_SCROLL } from "@/components/native/in-scroll";
import { haptic } from "@/lib/haptics";

/**
 * ‹ › to step through periods: two SwiftUI circle buttons (Liquid Glass on
 * iOS 26, bordered before), tonal circles on Android
 * (`step-buttons.android.tsx`). Same props on both.
 */
export type StepButtonsProps = {
  onPrev: () => void;
  onNext: () => void;
  canPrev?: boolean;
  canNext?: boolean;
  /** Spoken labels, e.g. "Previous month". */
  prevLabel: string;
  nextLabel: string;
  color: ColorValue;
  style?: StyleProp<ViewStyle>;
};

const glass = isLiquidGlassAvailable();

export function StepButtons(p: StepButtonsProps) {
  const look = (on: boolean) => [
    labelStyle("iconOnly"),
    buttonStyle(glass ? "glass" : "bordered"),
    buttonBorderShape("circle"),
    controlSize("large"),
    tint(p.color as string),
    disabled(!on),
  ];
  return (
    <Host {...IN_SCROLL} matchContents style={p.style}>
      <HStack spacing={10}>
        <Button
          label={p.prevLabel}
          systemImage="chevron.left"
          onPress={() => {
            haptic("select");
            p.onPrev();
          }}
          modifiers={look(p.canPrev ?? true)}
        />
        <Button
          label={p.nextLabel}
          systemImage="chevron.right"
          onPress={() => {
            haptic("select");
            p.onNext();
          }}
          modifiers={look(p.canNext ?? true)}
        />
      </HStack>
    </Host>
  );
}
