import { Button, Host, Label, Menu } from "@expo/ui/swift-ui";
import {
  buttonBorderShape,
  buttonStyle,
  controlSize,
  font,
  foregroundStyle,
  labelStyle,
} from "@expo/ui/swift-ui/modifiers";
import { isLiquidGlassAvailable } from "expo-glass-effect";

import {
  ATTACH_SOURCES,
  type AttachSource,
  attachSources,
} from "@/lib/attachments";
import { haptic } from "@/lib/haptics";
import { useColors } from "@/lib/theme";

const glass = isLiquidGlassAvailable();

/**
 * The chat's "+" beside the message box, as in Messages: a glass circle
 * that is a SwiftUI `Menu`, so on iOS 26 the menu grows out of the button
 * and shrinks back into it. Android: `attach-button.android.tsx`.
 */
export function ChatAttachButton(p: { onPick: (s: AttachSource) => void }) {
  const c = useColors();
  const sources = attachSources();
  if (!sources.length) return null;
  return (
    <Host matchContents>
      <Menu
        label={
          <Label
            title="Attach"
            systemImage="plus"
            modifiers={[
              labelStyle("iconOnly"),
              font({ size: 17, weight: "semibold" }),
              foregroundStyle({ type: "color", color: c.foreground }),
            ]}
          />
        }
        modifiers={[
          buttonStyle(glass ? "glass" : "bordered"),
          buttonBorderShape("circle"),
          controlSize("large"),
        ]}
      >
        {sources.map((s) => (
          <Button
            key={s}
            label={ATTACH_SOURCES[s].label}
            systemImage={ATTACH_SOURCES[s].symbol}
            onPress={() => {
              haptic("tap");
              p.onPick(s);
            }}
          />
        ))}
      </Menu>
    </Host>
  );
}
