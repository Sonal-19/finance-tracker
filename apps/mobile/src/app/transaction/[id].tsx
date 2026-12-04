import * as Clipboard from "expo-clipboard";
import { router, Stack, useLocalSearchParams } from "expo-router";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { confirmDelete } from "@/lib/actions";
import { formatAmount, formatDay, formatSignedAmount } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { useDeleteTransaction, useTransaction } from "@/lib/queries";
import { useColors } from "@/lib/theme";

/** One transaction; also what a long press previews from the lists. */
export default function TransactionScreen() {
  const c = useColors();
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useTransaction(Number(id));
  const del = useDeleteTransaction();
  const t = q.data;

  if (!t)
    return (
      <View style={[styles.center, { backgroundColor: c.background }]}>
        {q.isPending ? (
          <ActivityIndicator />
        ) : (
          <Text style={{ color: c.muted }}>
            {q.error?.message ?? "Not found"}
          </Text>
        )}
      </View>
    );

  const credit = t.type === "credit";
  const rows: [string, string | null | undefined][] = [
    ["Category", t.category.name],
    ["Payment method", t.account.name],
    ["Date", formatDay(t.date)],
    ["Book", t.book?.name],
    ["Event", t.event?.name],
    [
      "Original",
      t.originalAmount && t.originalCurrency
        ? `${t.originalCurrency} ${(t.originalAmount / 100).toFixed(2)} @ ${t.fxRate}`
        : null,
    ],
  ];

  return (
    <ScrollView
      style={{ backgroundColor: c.background }}
      contentContainerStyle={styles.body}
      contentInsetAdjustmentBehavior="automatic"
    >
      <Stack.Screen
        options={{
          title: t.note || t.category.name,
          headerShown: true,
          headerLargeTitle: false,
          headerBackTitle: "Back",
        }}
      />
      <View style={styles.hero}>
        <View
          style={[
            styles.icon,
            { backgroundColor: t.category.color ?? c.border },
          ]}
        >
          <Text style={styles.iconText}>
            {t.category.name.slice(0, 1).toUpperCase()}
          </Text>
        </View>
        <Text
          style={[styles.amount, { color: credit ? c.income : c.expense }]}
          selectable
        >
          {formatSignedAmount(t.amount, t.type)}
        </Text>
        <Text style={[styles.title, { color: c.foreground }]}>
          {t.note || t.category.name}
        </Text>
      </View>

      <View style={[styles.card, { backgroundColor: c.card }]}>
        {rows
          .filter(([, v]) => !!v)
          .map(([k, v], i) => (
            <View
              key={k}
              style={[
                styles.row,
                i > 0 && {
                  borderTopWidth: StyleSheet.hairlineWidth,
                  borderTopColor: c.border,
                },
              ]}
            >
              <Text style={[styles.key, { color: c.muted }]}>{k}</Text>
              <Text style={[styles.value, { color: c.foreground }]}>{v}</Text>
            </View>
          ))}
      </View>

      <View style={styles.actions}>
        <Action
          label="Edit"
          color={c.primary}
          onPress={() =>
            router.push({ pathname: "/add", params: { id: t.id } })
          }
        />
        <Action
          label="Duplicate"
          color={c.primary}
          onPress={() =>
            router.push({ pathname: "/add", params: { copy: t.id } })
          }
        />
        <Action
          label="Share"
          color={c.primary}
          onPress={() =>
            Share.share({
              message: `${t.note || t.category.name}: ${formatAmount(t.amount)} on ${formatDay(t.date)}`,
            })
          }
        />
        <Action
          label="Copy amount"
          color={c.primary}
          onPress={async () => {
            await Clipboard.setStringAsync((t.amount / 100).toFixed(2));
            haptic("success");
          }}
        />
        <Action
          label="Delete"
          color={c.expense}
          onPress={() =>
            confirmDelete(t.id, (id) =>
              del.mutate(id, { onSuccess: () => router.back() }),
            )
          }
        />
      </View>
    </ScrollView>
  );
}

function Action(props: { label: string; color: string; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable
      onPress={() => {
        haptic("tap");
        props.onPress();
      }}
      style={({ pressed }) => [
        styles.action,
        { backgroundColor: c.card, opacity: pressed ? 0.7 : 1 },
      ]}
    >
      <Text style={[styles.actionText, { color: props.color }]}>
        {props.label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  body: { padding: 20, gap: 20, paddingBottom: 60 },
  hero: { alignItems: "center", gap: 8, paddingVertical: 12 },
  icon: {
    width: 56,
    height: 56,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  iconText: { color: "#fff", fontWeight: "700", fontSize: 24 },
  amount: { fontSize: 40, fontWeight: "700", fontVariant: ["tabular-nums"] },
  title: { fontSize: 17, fontWeight: "500" },
  card: { borderRadius: 16, overflow: "hidden" },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 12,
  },
  key: { fontSize: 15 },
  value: { fontSize: 15, fontWeight: "500", flexShrink: 1, textAlign: "right" },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  action: {
    flexGrow: 1,
    flexBasis: "30%",
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: "center",
  },
  actionText: { fontSize: 15, fontWeight: "600" },
});
