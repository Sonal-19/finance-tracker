import {
  Host,
  Menu,
  Picker,
  Button as SButton,
  Text as SText,
} from "@expo/ui/swift-ui";
import {
  font,
  frame,
  pickerStyle,
  tag,
  tint,
} from "@expo/ui/swift-ui/modifiers";
import { SymbolView } from "expo-symbols";
import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  SectionList,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import Animated, {
  FadeIn,
  FadeInDown,
  FadeOut,
  LinearTransition,
} from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { AddFab } from "@/components/add-fab";
import { PullRefresh } from "@/components/pull-refresh";
import { SyncBanner } from "@/components/sync-banner";
import { TransactionRow } from "@/components/transaction-row";
import {
  CalendarModule,
  CategoriesModule,
  Tiles,
} from "@/components/txns/cards";
import { type Bar, PeriodChart } from "@/components/txns/period-chart";
import { PeriodDial } from "@/components/txns/period-dial";
import { formatAmount, formatAmountShort } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { todayYmd } from "@/lib/local";
import {
  barKeys,
  dayLabel,
  dayOfMonth,
  dayShort,
  daysBetween,
  type Mode,
  monthShort,
  offsetOf,
  previousSpan,
  type Range,
  rangeOf,
  relativeLabel,
  spanLabel,
  step,
} from "@/lib/periods";
import {
  type Txn,
  type TxnFilters,
  useTxnList,
  useTxnSummary,
} from "@/lib/queries";
import { useColors } from "@/lib/theme";

const MODES: { value: Mode; label: string }[] = [
  { value: "day", label: "D" },
  { value: "week", label: "W" },
  { value: "month", label: "M" },
  { value: "year", label: "Y" },
  { value: "all", label: "All" },
];

const MONTH_LETTERS = "JFMAMJJASOND";

/** "₹1,23,456" when whole rupees, else "₹1,23,456.50". */
const big = (paise: number) => formatAmount(paise).replace(/\.00$/, "");

/**
 * Transactions: one period at a time (day / week / month / year / all, like
 * the web's page), picked with the segmented control and moved through on
 * the tick dial. On top, the Health-style headline (what was spent, against
 * the period before) over a bar chart you can scrub; then figures, where
 * the money went (tap to filter), a calendar tinted by each day's spending,
 * and the list grouped by day. Search and Show (expenses / income) are in
 * the header. Works offline and without an account.
 */
export default function TransactionsScreen() {
  const c = useColors();
  const today = todayYmd();
  const [mode, setMode] = useState<Mode>("month");
  const [offset, setOffset] = useState(0);
  const [type, setType] = useState<"debit" | "credit" | undefined>();
  const [cats, setCats] = useState<number[]>([]);
  const [searching, setSearching] = useState(false);
  const [typed, setTyped] = useState("");
  const [q, setQ] = useState("");
  const [scrub, setScrub] = useState<number | null>(null);
  const [calShift, setCalShift] = useState(0);

  useEffect(() => {
    const id = setTimeout(() => setQ(typed.trim()), 300);
    return () => clearTimeout(id);
  }, [typed]);

  const date = mode === "all" ? today : step(mode, today, offset);
  const range: Range | null = mode === "all" ? null : rangeOf(mode, date);
  const prev =
    mode === "all" || !range ? null : previousSpan(mode, range, today);
  const filters: TxnFilters = useMemo(
    () => ({
      ...(range ? { from: range.from, to: range.to } : {}),
      ...(type ? { type } : {}),
      ...(cats.length ? { categoryIds: cats.join(",") } : {}),
      ...(q ? { q } : {}),
    }),
    [range?.from, range?.to, type, cats, q], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const summary = useTxnSummary(
    filters,
    prev ? { from: prev.from, to: prev.to } : undefined,
  );
  const list = useTxnList(filters);

  // The calendar shows the month the period starts in (moved with its own
  // chevrons).
  const calMonth = rangeOf(
    "month",
    step("month", range?.from ?? today, calShift),
  );
  const calSummary = useTxnSummary({
    from: calMonth.from,
    to: calMonth.to,
    ...(type ? { type } : {}),
    ...(cats.length ? { categoryIds: cats.join(",") } : {}),
    ...(q ? { q } : {}),
  });

  const s = summary.data;
  const kind = type === "credit" ? "income" : "expense";
  const main = s?.totals[kind] ?? 0;
  const before = s?.previous?.[kind] ?? 0;

  // ── bars ────────────────────────────────────────────────────────────────
  const chart = useMemo(() => {
    if (!s) return null;
    let span: Range | null = range;
    let unit: "day" | "month" = mode === "year" ? "month" : "day";
    if (mode === "all") {
      const first = s.days.reduce((m, d) => (d.date < m ? d.date : m), today);
      const from = rangeOf("month", step("month", today, -23)).from;
      span = { from: first > from ? first : from, to: today };
      unit = "month";
    }
    if (!span || mode === "day") return null;
    const byKey = new Map<string, number>();
    for (const d of s.days) {
      const key = unit === "month" ? d.date.slice(0, 7) : d.date;
      byKey.set(key, (byKey.get(key) ?? 0) + d[kind]);
    }
    const keys = barKeys(span, unit);
    const bars: Bar[] = keys.map((key, i) => {
      let label: string | null = null;
      if (unit === "month") {
        const m = Number(key.slice(5, 7));
        label =
          mode === "all"
            ? m === 1 || i === 0
              ? `${MONTH_LETTERS[m - 1]}'${key.slice(2, 4)}`
              : keys.length <= 12
                ? MONTH_LETTERS[m - 1]!
                : null
            : MONTH_LETTERS[m - 1]!;
      } else if (mode === "week") label = dayShort(key).slice(0, 1);
      else {
        const d = dayOfMonth(key);
        label = d === 1 || d % 7 === 1 ? String(d) : null;
      }
      return { key, value: byKey.get(key) ?? 0, label };
    });
    // The average over days (or months) so far, not ones still to come.
    const past = keys.filter(
      (k) => k <= (unit === "month" ? today.slice(0, 7) : today),
    );
    const avg = past.length
      ? past.reduce((a, k) => a + (byKey.get(k) ?? 0), 0) / past.length
      : null;
    return { bars, unit, avg };
  }, [s, range?.from, range?.to, mode, kind, today]); // eslint-disable-line react-hooks/exhaustive-deps

  const scrubbed = scrub !== null ? chart?.bars[scrub] : undefined;
  useEffect(() => setScrub(null), [mode, offset]);

  // ── what to call this period ───────────────────────────────────────────
  const title =
    mode === "all"
      ? "All time"
      : (relativeLabel(mode, offset) ?? spanLabel(mode, range!, today));
  const subtitle =
    mode === "all" || !range
      ? `${s?.totals.count ?? 0} entries`
      : mode === "day"
        ? dayLabel(range.from, today) === title
          ? `${dayOfMonth(range.from)} ${monthShort(range.from)} ${range.from.slice(0, 4)}`
          : ""
        : spanLabel(mode, range, today) === title
          ? ""
          : spanLabel(mode, range, today);

  const pickBar = (key: string) => {
    if (key.length === 7) {
      setMode("month");
      setOffset(offsetOf("month", `${key}-01`, today));
    } else {
      setMode("day");
      setOffset(offsetOf("day", key, today));
    }
  };
  const pickDay = (d: string) => {
    setMode("day");
    setOffset(offsetOf("day", d, today));
    setCalShift(0);
  };
  const changeMode = (m: Mode) => {
    haptic("select");
    // Keep the moment in view: switching week → month stays in that month.
    if (m !== "all")
      setOffset(offsetOf(m, mode === "all" ? today : date, today));
    else setOffset(0);
    setMode(m);
    setCalShift(0);
  };

  // ── list, by day ───────────────────────────────────────────────────────
  const pages = list.data?.pages ?? [];
  const dayTotals = Object.assign(
    {},
    ...pages.map((p) => p?.dayTotals ?? {}),
  ) as Record<string, { income: number; expense: number }>;
  const sections = useMemo(() => {
    const out: { date: string; data: Txn[] }[] = [];
    for (const t of pages.flatMap((p) => p?.items ?? [])) {
      const last = out.at(-1);
      if (last?.date === t.date) last.data.push(t);
      else out.push({ date: t.date, data: [t] });
    }
    return out;
  }, [pages]);

  const spentDays = range
    ? Math.max(
        1,
        daysBetween(range.from, range.to < today ? range.to : today) + 1,
      )
    : Math.max(1, s?.days.length ?? 1);
  const calSpend = new Map(
    (calSummary.data?.days ?? []).map((d) => [
      d.date,
      { income: d.income, expense: d.expense },
    ]),
  );
  const categories = (s?.categories ?? []).filter(
    (x) => x.type === (kind === "income" ? "credit" : "debit"),
  );
  const filtered = !!(type || cats.length || q);

  const header = (
    <View style={styles.headerWrap}>
      <View style={styles.titleRow}>
        <Text style={[styles.title, { color: c.foreground }]}>
          Transactions
        </Text>
        <Pressable
          hitSlop={8}
          onPress={() => {
            haptic("tap");
            setSearching((v) => !v);
            if (searching) setTyped("");
          }}
          accessibilityRole="button"
          accessibilityLabel={searching ? "Close search" : "Search"}
          style={({ pressed }) => [
            styles.round,
            { backgroundColor: c.card, opacity: pressed ? 0.7 : 1 },
          ]}
        >
          <SymbolView
            name={searching ? "xmark" : "magnifyingglass"}
            size={20}
            weight="semibold"
            tintColor={c.foreground}
          />
        </Pressable>
        {/* Fixed size: a self-sizing SwiftUI host can measure wrong here
            and push everything under it down. */}
        <View style={[styles.round, { backgroundColor: c.card }]}>
          <Host style={styles.menuHost}>
            <Menu
              label=""
              systemImage="line.3.horizontal.decrease"
              modifiers={[
                tint(c.foreground),
                font({ size: 19, weight: "semibold" }),
                frame({ width: 42, height: 42 }),
              ]}
            >
              <Picker
                label="Show"
                selection={type ?? "all"}
                onSelectionChange={(v) => {
                  haptic("select");
                  setType(v === "all" ? undefined : (v as "debit" | "credit"));
                }}
              >
                <SText modifiers={[tag("all")]}>Everything</SText>
                <SText modifiers={[tag("debit")]}>Expenses</SText>
                <SText modifiers={[tag("credit")]}>Income</SText>
              </Picker>
              {filtered ? (
                <SButton
                  label="Clear filters"
                  systemImage="xmark.circle"
                  role="destructive"
                  onPress={() => {
                    setType(undefined);
                    setCats([]);
                    setTyped("");
                    setSearching(false);
                  }}
                />
              ) : null}
            </Menu>
          </Host>
          {filtered ? (
            <View
              pointerEvents="none"
              style={[
                styles.dot,
                { backgroundColor: c.primary, borderColor: c.background },
              ]}
            />
          ) : null}
        </View>
      </View>

      {searching ? (
        <Animated.View
          entering={FadeInDown.duration(200)}
          exiting={FadeOut.duration(120)}
          style={[styles.search, { backgroundColor: c.card }]}
        >
          <SymbolView name="magnifyingglass" size={15} tintColor={c.muted} />
          <TextInput
            autoFocus
            value={typed}
            onChangeText={setTyped}
            placeholder="Note or category"
            placeholderTextColor={c.muted}
            returnKeyType="search"
            clearButtonMode="while-editing"
            style={[styles.searchInput, { color: c.foreground }]}
          />
        </Animated.View>
      ) : null}

      <View style={{ paddingHorizontal: 16 }}>
        <SyncBanner />
      </View>

      <Host style={styles.segment}>
        <Picker
          selection={mode}
          onSelectionChange={(v) => changeMode(v as Mode)}
          modifiers={[pickerStyle("segmented")]}
        >
          {MODES.map((m) => (
            <SText key={m.value} modifiers={[tag(m.value)]}>
              {m.label}
            </SText>
          ))}
        </Picker>
      </Host>

      {/* Headline: the period's total, or the bar under the finger. */}
      <View style={styles.headline} accessibilityLiveRegion="polite">
        <Text style={[styles.kicker, { color: c.muted }]}>
          {scrubbed
            ? chart?.unit === "month"
              ? `${monthShort(`${scrubbed.key}-01`).toUpperCase()} ${scrubbed.key.slice(0, 4)}`
              : dayLabel(scrubbed.key, today).toUpperCase()
            : kind === "expense"
              ? "SPENT"
              : "RECEIVED"}
        </Text>
        <Animated.Text
          key={scrubbed ? "scrub" : `${mode}${offset}`}
          entering={scrubbed ? undefined : FadeIn.duration(220)}
          style={[
            styles.amount,
            {
              color: scrubbed
                ? kind === "expense"
                  ? c.expense
                  : c.income
                : c.foreground,
            },
          ]}
          numberOfLines={1}
          adjustsFontSizeToFit
        >
          {big(scrubbed ? scrubbed.value : main)}
        </Animated.Text>
        <Text style={[styles.period, { color: c.muted }]}>
          {scrubbed ? title : [title, subtitle].filter(Boolean).join(" · ")}
        </Text>
        {!scrubbed && prev && s?.previous ? (
          <Compare main={main} before={before} kind={kind} label={prev.label} />
        ) : null}
      </View>

      {chart &&
      chart.bars.length > 1 &&
      !chart.bars.some((b) => b.value > 0) ? (
        <View style={[styles.noData, { borderColor: c.border }]}>
          <SymbolView name="chart.bar" size={22} tintColor={c.muted} />
          <Text style={[styles.noDataText, { color: c.muted }]}>
            No {kind === "expense" ? "spending" : "income"} in{" "}
            {title.toLowerCase().startsWith("this") ||
            title.toLowerCase().startsWith("last")
              ? title.toLowerCase()
              : title}
          </Text>
        </View>
      ) : null}
      {chart && chart.bars.length > 1 && chart.bars.some((b) => b.value > 0) ? (
        <View style={styles.chart}>
          <PeriodChart
            bars={chart.bars}
            color={kind === "expense" ? c.expense : c.income}
            average={chart.avg}
            onScrub={setScrub}
            onPick={pickBar}
          />
          {chart.avg ? (
            <Text style={[styles.avgText, { color: c.muted }]}>
              {chart.unit === "month" ? "Monthly" : "Daily"} average{" "}
              <Text style={{ color: c.foreground, fontWeight: "600" }}>
                {formatAmountShort(chart.avg)}
              </Text>
              {"  ·  "}Touch and drag to read a {chart.unit}
            </Text>
          ) : null}
        </View>
      ) : null}

      {mode !== "all" ? (
        <PeriodDial
          mode={mode}
          today={today}
          offset={offset}
          onChange={(n) => {
            setOffset(n);
            setCalShift(0);
          }}
        />
      ) : null}
      {mode !== "all" && offset !== 0 ? (
        <Pressable
          onPress={() => {
            haptic("tap");
            setOffset(0);
          }}
          style={[styles.todayPill, { backgroundColor: c.card }]}
          accessibilityRole="button"
        >
          <SymbolView
            name="arrow.uturn.forward"
            size={12}
            tintColor={c.primary}
          />
          <Text style={[styles.todayText, { color: c.primary }]}>
            {relativeLabel(mode, 0)}
          </Text>
        </Pressable>
      ) : null}

      {cats.length || q ? (
        <View style={styles.chips}>
          {q ? <Chip label={`“${q}”`} onClear={() => setTyped("")} /> : null}
          {cats.map((id) => (
            <Chip
              key={id}
              label={s?.categories.find((x) => x.id === id)?.name ?? "Category"}
              onClear={() => setCats((l) => l.filter((x) => x !== id))}
            />
          ))}
        </View>
      ) : null}

      {s ? (
        <Animated.View layout={LinearTransition} style={styles.modules}>
          <Tiles
            items={(
              [
                type
                  ? {
                      title: "Entries",
                      icon: "number",
                      value: String(s.totals.count),
                    }
                  : {
                      title: kind === "expense" ? "Income" : "Spent",
                      icon:
                        kind === "expense"
                          ? "arrow.down.left"
                          : "arrow.up.right",
                      value: formatAmountShort(
                        kind === "expense" ? s.totals.income : s.totals.expense,
                      ),
                      color: kind === "expense" ? c.income : c.expense,
                    },
                !type
                  ? {
                      title: "Net",
                      icon: "equal",
                      value: formatAmountShort(
                        s.totals.income - s.totals.expense,
                      ),
                      sub:
                        s.totals.income > 0
                          ? `${Math.round(((s.totals.income - s.totals.expense) / s.totals.income) * 100)}% of income kept`
                          : undefined,
                    }
                  : {
                      title: "Biggest category",
                      icon: "crown",
                      value: categories[0]?.name ?? "—",
                    },
                {
                  title:
                    mode === "year" || mode === "all"
                      ? "Per day"
                      : "Daily average",
                  icon: "calendar.day.timeline.left",
                  value: formatAmountShort(main / spentDays),
                  sub: `over ${spentDays} ${spentDays === 1 ? "day" : "days"}`,
                },
                {
                  title: "Entries",
                  icon: "list.bullet",
                  value: String(s.totals.count),
                  sub: s.totals.count
                    ? `avg ${formatAmountShort(main / Math.max(1, s.totals.count))}`
                    : undefined,
                },
              ] as Parameters<typeof Tiles>[0]["items"]
            ).filter(
              (t, i, all) => all.findIndex((x) => x.title === t.title) === i,
            )}
          />
          {categories.length ? (
            <CategoriesModule
              title={
                kind === "expense" ? "Where it went" : "Where it came from"
              }
              categories={categories}
              selected={cats}
              onToggle={(id) =>
                setCats((l) =>
                  l.includes(id) ? l.filter((x) => x !== id) : [...l, id],
                )
              }
            />
          ) : null}
          <CalendarModule
            month={calMonth}
            today={today}
            spend={calSpend}
            active={mode === "day" || mode === "week" ? range : null}
            onPickDay={pickDay}
            onMonth={(n) => setCalShift((v) => v + n)}
            canNext={calMonth.to < today}
          />
          <Text style={[styles.listTitle, { color: c.foreground }]}>
            {s.totals.count ? "Entries" : ""}
          </Text>
        </Animated.View>
      ) : null}
    </View>
  );

  return (
    <View style={styles.flex}>
      <SafeAreaView
        edges={["top"]}
        style={[styles.flex, { backgroundColor: c.background }]}
      >
        <SectionList
          sections={sections}
          keyExtractor={(t) => String(t.id)}
          stickySectionHeadersEnabled={false}
          renderSectionHeader={({ section }) => {
            const t = dayTotals[section.date];
            const net = t ? t.income - t.expense : null;
            return (
              <View style={styles.dayHead}>
                <Text style={[styles.dayLabel, { color: c.muted }]}>
                  {dayLabel(section.date, today).toUpperCase()}
                </Text>
                {net !== null ? (
                  <Text
                    style={[
                      styles.dayTotal,
                      { color: net >= 0 ? c.income : c.muted },
                    ]}
                  >
                    {net >= 0 ? "+" : "−"}
                    {formatAmount(Math.abs(net))}
                  </Text>
                ) : null}
              </View>
            );
          }}
          renderItem={({ item, index, section }) => (
            <View
              style={[
                styles.cell,
                index === 0 && styles.first,
                index === section.data.length - 1 && styles.last,
              ]}
            >
              <TransactionRow txn={item} />
              {index < section.data.length - 1 ? (
                <View
                  style={[styles.separator, { backgroundColor: c.border }]}
                />
              ) : null}
            </View>
          )}
          ListHeaderComponent={header}
          ListEmptyComponent={
            list.isPending ? (
              <ActivityIndicator style={{ padding: 32 }} />
            ) : (
              <View style={styles.empty}>
                <SymbolView name="tray" size={34} tintColor={c.muted} />
                <Text style={[styles.emptyTitle, { color: c.foreground }]}>
                  {filtered ? "Nothing matches" : "No entries"}
                </Text>
                <Text style={[styles.emptyText, { color: c.muted }]}>
                  {list.error && !list.data
                    ? list.error.message
                    : filtered
                      ? "Try another search or clear the filters."
                      : `Nothing added for ${title.toLowerCase()}.`}
                </Text>
              </View>
            )
          }
          ListFooterComponent={
            list.isFetchingNextPage ? (
              <ActivityIndicator style={{ padding: 16 }} />
            ) : undefined
          }
          onEndReached={() => {
            if (list.hasNextPage && !list.isFetchingNextPage)
              void list.fetchNextPage();
          }}
          onEndReachedThreshold={0.6}
          refreshControl={
            <PullRefresh
              onRefresh={() => {
                void list.refetch();
                void summary.refetch();
                void calSummary.refetch();
              }}
            />
          }
          keyboardDismissMode="on-drag"
          contentContainerStyle={styles.content}
        />
      </SafeAreaView>
      <AddFab />
    </View>
  );
}

function Compare(props: {
  main: number;
  before: number;
  kind: "income" | "expense";
  label: string;
}) {
  const c = useColors();
  const { main, before, kind, label } = props;
  if (before <= 0)
    return (
      <Text style={[styles.compare, { color: c.muted }]}>
        Nothing in {label} to compare
      </Text>
    );
  if (main === before)
    return (
      <Text style={[styles.compare, { color: c.muted }]}>Same as {label}</Text>
    );
  const up = main > before;
  // Spending more is the bad direction, earning more the good one.
  const worse = kind === "expense" ? up : !up;
  const pct = Math.round((Math.abs(main - before) / before) * 100);
  return (
    <View style={styles.compareRow}>
      <SymbolView
        name={up ? "arrow.up.right" : "arrow.down.right"}
        size={12}
        weight="bold"
        tintColor={worse ? c.expense : c.income}
      />
      <Text style={[styles.compare, { color: c.muted }]}>
        <Text
          style={{ color: worse ? c.expense : c.income, fontWeight: "600" }}
        >
          {pct}% {up ? "more" : "less"}
        </Text>{" "}
        than {label} ({formatAmountShort(before)})
      </Text>
    </View>
  );
}

function Chip(props: { label: string; onClear: () => void }) {
  const c = useColors();
  return (
    <Pressable
      onPress={() => {
        haptic("select");
        props.onClear();
      }}
      accessibilityRole="button"
      accessibilityLabel={`Remove filter ${props.label}`}
      style={[styles.chip, { backgroundColor: c.card }]}
    >
      <Text
        style={[styles.chipText, { color: c.foreground }]}
        numberOfLines={1}
      >
        {props.label}
      </Text>
      <SymbolView name="xmark.circle.fill" size={14} tintColor={c.muted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { paddingBottom: 170 },
  headerWrap: { gap: 12, paddingBottom: 4 },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 8,
    gap: 10,
  },
  title: { flex: 1, fontSize: 34, fontWeight: "700" },
  round: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: "center",
    justifyContent: "center",
  },
  menuHost: { width: 42, height: 42 },
  dot: {
    position: "absolute",
    top: 6,
    right: 6,
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 2,
  },
  search: {
    marginHorizontal: 16,
    borderRadius: 12,
    paddingHorizontal: 10,
    height: 38,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  searchInput: { flex: 1, fontSize: 17 },
  segment: { marginHorizontal: 16, height: 32 },
  headline: { paddingHorizontal: 16, marginTop: 4 },
  kicker: { fontSize: 13, fontWeight: "600", letterSpacing: 0.4 },
  amount: {
    fontSize: 40,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
    letterSpacing: -0.5,
  },
  period: { fontSize: 15, fontWeight: "500" },
  compareRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 4,
  },
  compare: { fontSize: 13, marginTop: 4, flexShrink: 1 },
  chart: { paddingHorizontal: 16, gap: 6 },
  avgText: { fontSize: 12 },
  noData: {
    marginHorizontal: 16,
    height: 120,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    borderStyle: "dashed",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  noDataText: { fontSize: 14, fontWeight: "500" },
  todayPill: {
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    marginTop: -4,
  },
  todayText: { fontSize: 13, fontWeight: "600" },
  chips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    paddingHorizontal: 16,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingLeft: 12,
    paddingRight: 8,
    paddingVertical: 6,
    borderRadius: 999,
    maxWidth: 220,
  },
  chipText: { fontSize: 13, fontWeight: "600", flexShrink: 1 },
  modules: { gap: 12, marginTop: 4 },
  listTitle: {
    fontSize: 22,
    fontWeight: "700",
    paddingHorizontal: 16,
    marginTop: 10,
  },
  dayHead: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "baseline",
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 6,
  },
  dayLabel: { fontSize: 12, fontWeight: "600", letterSpacing: 0.3 },
  dayTotal: { fontSize: 13, fontWeight: "600", fontVariant: ["tabular-nums"] },
  cell: { marginHorizontal: 16, overflow: "hidden" },
  first: { borderTopLeftRadius: 18, borderTopRightRadius: 18 },
  last: { borderBottomLeftRadius: 18, borderBottomRightRadius: 18 },
  separator: {
    position: "absolute",
    bottom: 0,
    left: 68,
    right: 0,
    height: StyleSheet.hairlineWidth,
  },
  empty: { alignItems: "center", padding: 40, gap: 8 },
  emptyTitle: { fontSize: 17, fontWeight: "600" },
  emptyText: { fontSize: 14, textAlign: "center" },
});
