import {
  Button,
  Host,
  HStack,
  Image,
  Menu,
  Spacer,
  Text,
} from "@expo/ui/swift-ui";
import {
  buttonStyle,
  contentShape,
  font,
  foregroundStyle,
  frame,
  padding,
  shapes,
} from "@expo/ui/swift-ui/modifiers";
import type { StyleProp, ViewStyle } from "react-native";

import { IN_SCROLL } from "@/components/native/in-scroll";
import {
  ATTACH_SOURCES,
  type AttachSource,
  attachSources,
} from "@/lib/attachments";
import { haptic } from "@/lib/haptics";

/**
 * A list row ("📎 Add bill or receipt · 2 of 5") that opens a native menu of
 * where the file comes from: SwiftUI `Menu` on iOS, a Material bottom sheet
 * on Android (`attach-menu.android.tsx`). Same props on both.
 */
export type AttachMenuProps = {
  title: string;
  /** Right-aligned, muted (e.g. "2 of 5"). */
  detail?: string;
  onPick: (source: AttachSource) => void;
  color: string;
  muted: string;
  style?: StyleProp<ViewStyle>;
};

export function AttachMenu(p: AttachMenuProps) {
  const sources = attachSources();
  return (
    <Host
      {...IN_SCROLL}
      style={[{ height: 50, alignSelf: "stretch" }, p.style]}
    >
      <Menu
        label={
          <HStack
            spacing={12}
            modifiers={[
              padding({ horizontal: 16 }),
              frame({ maxWidth: Number.POSITIVE_INFINITY, minHeight: 50 }),
              contentShape(shapes.rectangle()),
            ]}
          >
            <Image systemName="paperclip" size={18} color={p.color} />
            <Text
              modifiers={[
                font({ size: 17 }),
                foregroundStyle({ type: "color", color: p.color }),
              ]}
            >
              {p.title}
            </Text>
            <Spacer />
            {p.detail ? (
              <Text
                modifiers={[
                  font({ size: 15 }),
                  foregroundStyle({ type: "color", color: p.muted }),
                ]}
              >
                {p.detail}
              </Text>
            ) : null}
          </HStack>
        }
        modifiers={[buttonStyle("plain")]}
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
