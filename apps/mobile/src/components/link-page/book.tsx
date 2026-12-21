import { Image } from "expo-image";
import { useMemo, useState } from "react";
import {
  Linking,
  Modal,
  Pressable,
  ScrollView,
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
import { haptic } from "@/lib/haptics";
import { rippleClip, useRipple } from "@/lib/press";
import {
  bookFileUrl,
  type PublicBook,
  useReportPayment,
} from "@/lib/public-links";
import { useColors } from "@/lib/theme";

import { ClaimCard, monthLabel, Panel, PayCard, s, Tile } from "./common";

// A book someone shared by link (`/s/<token>`), the native twin of the
// web's `routes/s.$token.tsx`.

type Item = PublicBook["items"][number];
type Category = PublicBook["months"][number]["categories"][number];

/** Every month's spending added up per category, biggest first. */
function periodCategories(months: PublicBook["months"]) {
  const byId = new Map<number, Category>();
  for (const m of months)
    for (const c of m.categories) {
      const prev = byId.get(c.categoryId);
      byId.set(
        c.categoryId,
        prev
          ? {
              ...prev,
              amount: prev.amount + c.amount,
              count: prev.count + c.count,
            }
          : { ...c },
      );
    }
  return [...byId.values()].sort((a, b) => b.amount - a.amount);
}

const ymd = (d: unknown) => String(d).slice(0, 10);

function groupByDay(items: Item[]) {
  const days: { date: string; items: Item[] }[] = [];
  for (const t of items) {
    const d = ymd(t.date);
    const last = days[days.length - 1];
    if (last?.date === d) last.items.push(t);
    else days.push({ date: d, items: [t] });
  }
  return days;
}

/** "1 Dec 2026 – 31 Dec 2026", "From 1 Dec", or nothing. */
function periodLabel(from: string | null, to: string | null) {
  if (from && to) return `${formatDay(ymd(from))} – ${formatDay(ymd(to))}`;
  if (from) return `From ${formatDay(ymd(from))}`;
  if (to) return `Until ${formatDay(ymd(to))}`;
  return null;
}

export function SharedBook({
  token,
  data,
}: {
  token: string;
  data: PublicBook;
}) {
  const c = useColors();
  const { book, totals, items } = data;
  const due = totals.due;
  const settled = due !== null && totals.spent > 0 && due <= 0;
  const period = periodLabel(data.fromDate, data.toDate);
  const report = useReportPayment(token, data.ownerName);
  const [preview, setPreview] = useState<string | null>(null);

  const categories = useMemo(() => periodCategories(data.months), [data]);
  const [picked, setPicked] = useState<ReadonlySet<number>>(new Set());
  const filtering = picked.size > 0;
  const toggle = (id: number) => {
    haptic("select");
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // While some categories are picked, only their spending shows (payments
  // received belong to no category, so they're left out).
  const months = data.months
    .map((m) => {
      const inMonth = items.filter((t) => ymd(t.date).startsWith(m.month));
      if (!filtering) return { ...m, days: groupByDay(inMonth) };
      const cats = m.categories.filter((x) => picked.has(x.categoryId));
      return {
        ...m,
        categories: cats,
        spent: cats.reduce((n, x) => n + x.amount, 0),
        received: 0,
        count: cats.reduce((n, x) => n + x.count, 0),
        days: groupByDay(
          inMonth.filter(
            (t) => t.type === "debit" && picked.has(t.category.id),
          ),
        ),
      };
    })
    .filter((m) => !filtering || m.count > 0);

  return (
    <>
      <Panel>
        <View style={st.head}>
          <EntityIcon icon={book.icon} color={book.color} size={52} />
          <View style={{ flex: 1 }}>
            <Text style={[s.h1, { color: c.foreground }]} numberOfLines={2}>
              {book.name}
            </Text>
            <Text style={[s.muted, { color: c.muted }]}>
              Shared by {data.ownerName}
              {period ? ` · ${period}` : ""}
            </Text>
          </View>
        </View>
        {data.message ? (
          <Text style={{ color: c.foreground, fontSize: 15 }}>
            {data.message}
          </Text>
        ) : null}
        {due === null ? (
          <View style={st.total}>
            <Text style={[s.muted, { color: c.muted }]}>Total spent</Text>
            <Text style={[st.big, s.tabular, { color: c.foreground }]}>
              {formatAmount(totals.spent)}
            </Text>
            <Text style={{ color: c.muted, fontSize: 12 }}>
              {totals.count} {totals.count === 1 ? "entry" : "entries"}
            </Text>
          </View>
        ) : (
          <>
            <View style={st.total}>
              {settled ? (
                <View style={[st.pill, { backgroundColor: c.surface }]}>
                  <SymbolView
                    name="checkmark.circle.fill"
                    size={15}
                    tintColor={c.income}
                  />
                  <Text style={{ color: c.income, fontWeight: "600" }}>
                    All paid
                  </Text>
                </View>
              ) : (
                <Text style={[s.muted, { color: c.muted }]}>
                  Yet to be paid
                </Text>
              )}
              <Text style={[st.big, s.tabular, { color: c.foreground }]}>
                {formatAmount(Math.max(due, 0))}
              </Text>
              {due < 0 ? (
                <Text style={{ color: c.muted, fontSize: 12 }}>
                  {formatAmount(-due)} paid extra
                </Text>
              ) : null}
            </View>
            <View style={st.tiles}>
              <Tile label="Spent" value={totals.spent} />
              <Tile
                label="Paid back"
                value={totals.received}
                color={c.income}
              />
            </View>
          </>
        )}
      </Panel>

      {data.upi && !settled ? (
        <PayCard
          upi={data.upi}
          due={due !== null && due > 0 ? due : null}
          note={book.name}
        />
      ) : null}

      {!settled || data.pendingClaims.length > 0 ? (
        <ClaimCard
          owner={data.ownerName}
          due={due !== null && due > 0 ? due : null}
          pending={data.pendingClaims}
          blurb={`Already paid? Let ${data.ownerName} know. It shows as paid here once they confirm.`}
          fields={[
            { key: "payerName", label: "Your name (optional)", max: 60 },
            {
              key: "reference",
              label: "UPI reference (optional)",
              hint: "The UTR / transaction ID from your app.",
              max: 40,
            },
          ]}
          busy={report.isPending}
          onSend={(amount, x) =>
            report.mutateAsync({
              amount,
              payerName: x.payerName ?? null,
              reference: x.reference ?? null,
            })
          }
        />
      ) : null}

      {categories.length > 1 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={st.chipsRow}
          contentContainerStyle={st.chips}
        >
          <Chip
            on={!filtering}
            onPress={() => setPicked(new Set())}
            label="All"
          />
          {categories.map((x) => (
            <Chip
              key={x.categoryId}
              on={picked.has(x.categoryId)}
              onPress={() => toggle(x.categoryId)}
              label={x.name}
              icon={x.icon}
              color={x.color}
              amount={x.amount}
            />
          ))}
        </ScrollView>
      ) : null}

      <Text style={[s.h3, { color: c.foreground, marginTop: 4 }]}>
        Month by month
      </Text>
      {months.length === 0 ? (
        <Text style={[s.muted, { color: c.muted, textAlign: "center" }]}>
          Nothing here yet
        </Text>
      ) : (
        months.map((m) => (
          <MonthCard
            key={m.month}
            month={m}
            separate={due !== null}
            token={token}
            picked={picked}
            onToggle={categories.length > 1 ? toggle : undefined}
            onPreview={setPreview}
          />
        ))
      )}
      {data.truncated ? (
        <Text style={{ color: c.muted, fontSize: 12, textAlign: "center" }}>
          Showing the latest {items.length} entries. The totals above count all
          of them.
        </Text>
      ) : null}
      <Text style={{ color: c.muted, fontSize: 12, textAlign: "center" }}>
        A read-only page from {data.ownerName}.
      </Text>

      <Preview uri={preview} onClose={() => setPreview(null)} />
    </>
  );
}

function Chip({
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

/** One month: what it came to, where the money went, then every entry. */
function MonthCard({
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

/** A bill photo, full screen. */
function Preview({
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

const st = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", gap: 14 },
  total: { alignItems: "center", gap: 2, marginTop: 6 },
  big: { fontSize: 32, fontWeight: "700" },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  tiles: { flexDirection: "row", gap: 8 },
  chipsRow: { marginHorizontal: -16 },
  chips: { gap: 8, paddingHorizontal: 16 },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderWidth: 1,
    borderRadius: 999,
    paddingVertical: 4,
    paddingRight: 12,
  },
  month: {
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: "hidden",
  },
  monthHead: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  cats: { paddingHorizontal: 10, paddingVertical: 8, gap: 2 },
  cat: { borderRadius: 10, paddingHorizontal: 6, paddingVertical: 5, gap: 5 },
  catRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  catAmount: { width: 96, textAlign: "right", fontWeight: "500" },
  bar: { height: 6, borderRadius: 3, marginLeft: 32, overflow: "hidden" },
  day: {
    paddingHorizontal: 16,
    paddingVertical: 7,
    fontSize: 12,
    fontWeight: "600",
  },
  item: { paddingHorizontal: 16, paddingVertical: 12, gap: 8 },
  itemRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  files: { flexDirection: "row", flexWrap: "wrap", gap: 8, paddingLeft: 48 },
  thumb: { width: 72, height: 72, borderRadius: 10 },
  file: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
    maxWidth: 220,
  },
  preview: { flex: 1 },
  close: { position: "absolute", right: 16 },
});
