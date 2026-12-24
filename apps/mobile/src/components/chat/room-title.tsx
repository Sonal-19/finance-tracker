import { isLiquidGlassAvailable } from "expo-glass-effect";
import {
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";

import type { RoomData } from "@/components/chat/types";
import { Avatar } from "@/components/ui";
import { haptic } from "@/lib/haptics";
import { IOS } from "@/lib/platform";
import { pressedStyle } from "@/lib/press";
import { useColors } from "@/lib/theme";

/** What the back button and the ••• menu take of the bar on iPhone. */
const BAR_BUTTONS = 160;

/** On iOS 26 the bar item draws its own Liquid Glass capsule around it. */
const glass = IOS && isLiquidGlassAvailable();

/** The chat's title, next to the back button: avatar, name, then the username
 * or "typing…", in a Liquid Glass capsule like the back button's circle.
 * Tapping it opens their page. */
export function RoomTitle({
  d,
  other,
  typing,
  onPress,
}: {
  d: RoomData | undefined;
  /** A direct chat's other person. */
  other: RoomData["room"]["members"][number] | undefined;
  typing: boolean;
  onPress?: () => void;
}) {
  const c = useColors();
  const { width } = useWindowDimensions();
  return (
    <Pressable
      disabled={!onPress}
      onPress={() => {
        haptic("tap");
        onPress?.();
      }}
      accessibilityRole={onPress ? "button" : "header"}
      accessibilityHint={onPress ? "Opens their page" : undefined}
      style={({ pressed }) => [
        styles.row,
        // A bar item is as wide as its content: cap it, so a long name is cut.
        IOS && { maxWidth: width - BAR_BUTTONS },
        glass && styles.pill,
        pressedStyle(pressed, 0.7),
      ]}
    >
      {other ? (
        <Avatar
          name={other.name}
          linked
          size={34}
          face={other.avatar}
          userId={other.id}
        />
      ) : null}
      <View style={styles.text}>
        <Text numberOfLines={1} style={[styles.name, { color: c.foreground }]}>
          {d?.room.title ?? ""}
        </Text>
        <Text
          numberOfLines={1}
          style={{ color: typing ? c.primary : c.muted, fontSize: 12 }}
        >
          {typing ? "typing…" : (d?.room.subtitle ?? "")}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  /** The avatar sits evenly inside the capsule's round end. */
  pill: { height: 44, paddingLeft: 5, paddingRight: 16 },
  text: { flexShrink: 1 },
  name: { fontSize: 17, fontWeight: "600" },
});
