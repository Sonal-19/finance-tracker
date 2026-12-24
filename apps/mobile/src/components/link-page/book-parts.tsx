import { Image } from "expo-image";
import {
  Linking,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { NativeButton } from "@/components/native/button";
import { SymbolView } from "@/components/symbol";
import { EntityIcon } from "@/components/ui";
import { API_URL } from "@/lib/config";
import { formatAmount, formatDay, formatSignedAmount } from "@/lib/format";
import { rippleClip, useRipple } from "@/lib/press";
import { bookFileUrl, type PublicBook } from "@/lib/public-links";
import { useColors } from "@/lib/theme";

import { st } from "./book-parts.styles";
import { groupByDay } from "./book-periods";
import { monthLabel } from "./common";
import { s } from "./link.styles";

export function Chip({
  on,
  onPress,
  label,
  icon,
  color,
  amount,
}: {
  on: boolean;
  onPress: () => void;
  label: string;
  icon?: string | null;
  color?: string | null;
  amount?: number;
}) {
  const c = useColors();
  const ripple = useRipple();
  return (
    <Pressable
      android_ripple={ripple}
      onPress={onPress}
      style={[
        rippleClip,
        st.chip,
        {
          borderColor: on ? c.primary : c.border,
          backgroundColor: on ? c.accent : c.card,
          paddingLeft: icon ? 4 : 12,
        },
      ]}
    >
      {icon !== undefined ? (
        <EntityIcon icon={icon} color={color} size={24} />
      ) : null}
      <Text style={{ color: on ? c.accentText : c.foreground, fontSize: 14 }}>
        {label}
      </Text>
      {amount !== undefined ? (
        <Text style={[s.tabular, { color: c.muted, fontSize: 12 }]}>
          {formatAmount(amount)}
        </Text>
      ) : null}
    </Pressable>
  );
}

type MonthSection = PublicBook["months"][number] & {
  days: ReturnType<typeof groupByDay>;
};

export function MonthCard({
  month,
  separate,
  token,
  picked,
  onToggle,
  onPreview,
}: {
  month: MonthSection;
  separate: boolean;
  token: string;
  picked: ReadonlySet<number>;
  onToggle?: (id: number) => void;
  onPreview: (uri: string) => void;
}) {
  const c = useColors();
  const ripple = useRipple();
  const top = month.categories[0]?.amount ?? 0;
  const line = {
    borderColor: c.border,
    borderBottomWidth: StyleSheet.hairlineWidth,
  };
  return (
    <View
      style={[st.month, { backgroundColor: c.card, borderColor: c.border }]}
    >
      <View style={[st.monthHead, line]}>
        <View>
          <Text style={[s.h3, { color: c.foreground }]}>
            {monthLabel(month.month)}
          </Text>
          <Text style={{ color: c.muted, fontSize: 12 }}>
            {month.count} {month.count === 1 ? "entry" : "entries"}
          </Text>
        </View>
        <View style={{ alignItems: "flex-end" }}>
          <Text style={{ color: c.muted, fontSize: 12 }}>Spent</Text>
          <Text
            style={[
              s.tabular,
              { color: c.foreground, fontSize: 18, fontWeight: "700" },
            ]}
          >
            {formatAmount(month.spent)}
          </Text>
          {separate && month.received > 0 ? (
            <Text style={[s.tabular, { color: c.income, fontSize: 12 }]}>
              {formatSignedAmount(month.received, "credit")} paid back
            </Text>
          ) : null}
        </View>
      </View>

      {month.categories.length > 0 ? (
        <View style={[st.cats, line]}>
          {month.categories.map((x) => (
            <Pressable
              android_ripple={ripple}
              key={x.categoryId}
              disabled={!onToggle}
              onPress={() => onToggle?.(x.categoryId)}
              style={({ pressed }) => [
                st.cat,
                ((pressed && !ripple) || picked.has(x.categoryId)) && {
                  backgroundColor: c.surface,
                },
              ]}
            >
              <View style={st.catRow}>
                <EntityIcon icon={x.icon} color={x.color} size={24} />
                <Text
                  style={{ color: c.foreground, flex: 1 }}
                  numberOfLines={1}
                >
                  {x.name}
                </Text>
                <Text style={[s.tabular, { color: c.muted, fontSize: 12 }]}>
                  {month.spent > 0
                    ? `${Math.round((x.amount / month.spent) * 100)}%`
                    : ""}
                </Text>
                <Text
                  style={[s.tabular, st.catAmount, { color: c.foreground }]}
                >
                  {formatAmount(x.amount)}
                </Text>
              </View>
              <View style={[st.bar, { backgroundColor: c.surface }]}>
                <View
                  style={{
                    height: "100%",
                    borderRadius: 3,
                    width: `${top > 0 ? Math.max((x.amount / top) * 100, 2) : 0}%`,
                    backgroundColor: x.color ?? c.primary,
                  }}
                />
              </View>
            </Pressable>
          ))}
        </View>
      ) : null}

      {month.days.map((g) => (
        <View key={g.date}>
          <Text
            style={[
              st.day,
              line,
              { color: c.foreground, backgroundColor: c.surface },
            ]}
          >
            {formatDay(g.date)}
          </Text>
          {g.items.map((t, i) => (
            <View
              key={t.id}
              style={[
                st.item,
                i > 0 && {
                  borderTopWidth: StyleSheet.hairlineWidth,
                  borderColor: c.border,
                },
              ]}
            >
              <View style={st.itemRow}>
                <EntityIcon icon={t.category.icon} color={t.category.color} />
                <View style={{ flex: 1 }}>
                  <Text
                    style={{ color: c.foreground, fontWeight: "500" }}
                    numberOfLines={1}
                  >
                    {t.type === "credit" ? "Payment received" : t.category.name}
                  </Text>
                  {t.note ? (
                    <Text style={{ color: c.muted, fontSize: 12 }}>
                      {t.note}
                    </Text>
                  ) : null}
                </View>
                <Text
                  style={[
                    s.tabular,
                    {
                      fontWeight: "600",
                      color: t.type === "credit" ? c.income : c.foreground,
                    },
                  ]}
                >
                  {t.type === "credit"
                    ? formatSignedAmount(t.amount, "credit")
                    : formatAmount(t.amount)}
                </Text>
              </View>
              {t.attachments.length > 0 ? (
                <View style={st.files}>
                  {t.attachments.map((a) => {
                    const uri = bookFileUrl(API_URL, token, a.id);
                    return a.contentType.startsWith("image/") ? (
                      <Pressable
                        android_ripple={ripple}
                        key={a.id}
                        onPress={() => onPreview(uri)}
                        style={[rippleClip, { borderRadius: 10 }]}
                      >
                        <Image
                          source={{ uri }}
                          style={[st.thumb, { backgroundColor: c.surface }]}
                          contentFit="cover"
                          accessibilityLabel={a.fileName}
                        />
                      </Pressable>
                    ) : (
                      <Pressable
                        android_ripple={ripple}
                        key={a.id}
                        onPress={() => void Linking.openURL(uri)}
                        style={[rippleClip, st.file, { borderColor: c.border }]}
                      >
                        <SymbolView
                          name="doc.richtext.fill"
                          size={14}
                          tintColor={c.muted}
                        />
                        <Text
                          style={{ color: c.foreground, fontSize: 12 }}
                          numberOfLines={1}
                        >
                          {a.fileName}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              ) : null}
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

export function Preview({
  uri,
  onClose,
}: {
  uri: string | null;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const c = useColors();
  return (
    <Modal
      visible={!!uri}
      animationType="fade"
      onRequestClose={onClose}
      transparent
    >
      <Pressable
        style={[st.preview, { backgroundColor: c.background }]}
        onPress={onClose}
      >
        {uri ? (
          <Image source={{ uri }} style={{ flex: 1 }} contentFit="contain" />
        ) : null}
        <NativeButton
          label="Close"
          symbol="xmark"
          iconOnly
          variant="glass"
          scheme="dark"
          color="white"
          onPress={onClose}
          style={[st.close, { top: insets.top + 8 }]}
        />
      </Pressable>
    </Modal>
  );
}
