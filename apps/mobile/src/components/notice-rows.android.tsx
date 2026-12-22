import { router } from "expo-router";
import { View } from "react-native";

import { glyphOf, NativeRow, RowCard } from "@/components/native/rows.android";
import type { NoticeRowsProps } from "@/components/notice-rows";
import { ago, NOTICE_ICON } from "@/lib/notice-look";
import { useColors } from "@/lib/theme";

/** The inbox as one native list; the iPhone's rows are `notice-rows.tsx`. */
export function NoticeRows(props: NoticeRowsProps) {
  const c = useColors();
  return (
    <View style={{ marginHorizontal: 16 }}>
      <RowCard>
        {props.items.map((n) => (
          <NativeRow
            key={n.id}
            spec={{
              title: n.title,
              bold: !n.readAt,
              subtitle: n.body ?? undefined,
              subtitleLines: 3,
              lead: {
                glyph: glyphOf(NOTICE_ICON[n.kind] ?? "bell.fill"),
                background: n.readAt ? c.surface : c.primary,
                tint: n.readAt ? c.muted : c.onPrimary,
              },
              value: {
                text: ago(n.createdAt),
                color: n.readAt ? c.muted : c.primary,
                strong: false,
              },
            }}
            onPress={() => {
              props.onOpen(n);
              const to = props.target(n);
              if (to) router.push(to);
            }}
            onLongPress={() => props.onMenu(n)}
          />
        ))}
      </RowCard>
    </View>
  );
}
