import { StyleSheet, Text, useWindowDimensions, View } from "react-native";

import type { RoomData } from "@/components/chat/types";
import { Avatar } from "@/components/ui";
import { IOS } from "@/lib/platform";
import { useColors } from "@/lib/theme";

/** What the back button and the ••• menu take of the bar on iPhone. */
const BAR_BUTTONS = 160;

/** The chat's title, next to the back button: avatar, name, then the username
 * or "typing…". */
export function RoomTitle({
  d,
  other,
  typing,
}: {
  d: RoomData | undefined;
  /** A direct chat's other person. */
  other: RoomData["room"]["members"][number] | undefined;
  typing: boolean;
}) {
  const c = useColors();
  const { width } = useWindowDimensions();
  return (
    <View
      style={[
        styles.row,
        // A bar item is as wide as its content: cap it, so a long name is cut.
        IOS && { maxWidth: width - BAR_BUTTONS },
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
        <Text
          numberOfLines={1}
          accessibilityRole="header"
          style={[styles.name, { color: c.foreground }]}
        >
          {d?.room.title ?? ""}
        </Text>
        <Text
          numberOfLines={1}
          style={{ color: typing ? c.primary : c.muted, fontSize: 12 }}
        >
          {typing ? "typing…" : (d?.room.subtitle ?? "")}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  text: { flexShrink: 1 },
  name: { fontSize: 17, fontWeight: "600" },
});
