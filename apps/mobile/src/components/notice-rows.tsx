import type { Href } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { SymbolView } from "@/components/symbol";
import { ZoomLink } from "@/components/zoom-link";
import { ago, NOTICE_ICON } from "@/lib/notice-look";
import type { Notice } from "@/lib/notifications";
import { useRipple, useTapGuard } from "@/lib/press";
import { useColors } from "@/lib/theme";

export type NoticeRowsProps = {
  items: Notice[];
  /** The screen a notice opens, if any. */
  target: (n: Notice) => Href | undefined;
  onOpen: (n: Notice) => void;
  onMenu: (n: Notice) => void;
};

/** The inbox's rows. Android: one native list (`notice-rows.android.tsx`). */
export function NoticeRows({ items, ...rest }: NoticeRowsProps) {
  return items.map((n) => <Row key={n.id} n={n} {...rest} />);
}

function Row({ n, ...props }: { n: Notice } & Omit<NoticeRowsProps, "items">) {
  const c = useColors();
  const tap = useTapGuard();
  const ripple = useRipple();
  return (
    <ZoomLink href={props.target(n)} onPress={() => props.onOpen(n)}>
      <Pressable
        onPressIn={tap.onPressIn}
        onPress={(e) => {
          if (tap.moved(e)) e.preventDefault();
          else if (!props.target(n)) props.onOpen(n);
        }}
        onLongPress={() => props.onMenu(n)}
        delayLongPress={300}
        android_ripple={ripple}
      >
        {({ pressed }) => (
          <View
            style={[
              styles.row,
              {
                backgroundColor: pressed && !ripple ? c.border : c.background,
              },
            ]}
          >
            <View
              style={[
                styles.icon,
                { backgroundColor: n.readAt ? c.card : c.primary },
              ]}
            >
              <SymbolView
                name={NOTICE_ICON[n.kind] ?? "bell.fill"}
                size={18}
                tintColor={n.readAt ? c.muted : c.onPrimary}
              />
            </View>
            <View style={styles.text}>
              <View style={styles.top}>
                <Text
                  style={[
                    styles.title,
                    {
                      color: c.foreground,
                      fontWeight: n.readAt ? "500" : "700",
                    },
                  ]}
                  numberOfLines={1}
                >
                  {n.title}
                </Text>
                <Text style={{ color: c.muted, fontSize: 13 }}>
                  {ago(n.createdAt)}
                </Text>
              </View>
              <Text style={{ color: c.muted, fontSize: 14 }} numberOfLines={3}>
                {n.body}
              </Text>
            </View>
            {n.readAt ? null : (
              <View style={[styles.dot, { backgroundColor: c.primary }]} />
            )}
          </View>
        )}
      </Pressable>
    </ZoomLink>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    alignItems: "flex-start",
  },
  icon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  text: { flex: 1, gap: 3 },
  top: { flexDirection: "row", alignItems: "center", gap: 8 },
  title: { flex: 1, fontSize: 16 },
  dot: { width: 9, height: 9, borderRadius: 5, marginTop: 14 },
});
