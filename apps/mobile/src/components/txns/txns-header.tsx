import { Stack } from "expo-router";
import { useEffect, useRef } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import Animated, {
  FadeIn,
  FadeInDown,
  FadeOut,
  LinearTransition,
} from "react-native-reanimated";
import type { SearchBarCommands } from "react-native-screens";
import { useBookMenu } from "@/components/book-switcher";
import { Segmented } from "@/components/native/segmented";
import { useScanButton } from "@/components/scan-button";
import { SymbolView } from "@/components/symbol";
import { SyncBanner } from "@/components/sync-banner";
import {
  CalendarModule,
  CategoriesModule,
  Tiles,
} from "@/components/txns/cards";
import { PeriodChart } from "@/components/txns/period-chart";
import { PeriodDial } from "@/components/txns/period-dial";
import { formatAmountShort } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { dayLabel, monthShort, relativeLabel } from "@/lib/periods";
import { IOS } from "@/lib/platform";
import { useColors } from "@/lib/theme";
import { useToolbarIcon } from "@/lib/toolbar-icons";
import { big, MODES, type TxnPeriod } from "./use-txn-period";

/**
 * The nav bar: book, Show (everything / expenses / income, plus Clear
 * filters while any is on; the icon fills then) and the AI scan. Search:
 * iPhone, the system search bar under the large title; Android, a search button that opens the field in `TxnsHeader`.
 */
export function TxnsToolbar({ v }: { v: TxnPeriod }) {
  const c = useColors();
  const { type, setType, setCats, searching, setSearching, typed, setTyped } =
    v;
  // Clearing from elsewhere (the search chip, Clear filters) empties the
  // native field too.
  const search = useRef<SearchBarCommands>(null);
  useEffect(() => {
    if (!typed) search.current?.clearText();
  }, [typed]);
  const bookMenu = useBookMenu();
  const scanButton = useScanButton();
  const tb_search = useToolbarIcon(searching ? "xmark" : "magnifyingglass");
  const tb_filter = useToolbarIcon(
    v.filtered
      ? "line.3.horizontal.decrease.circle.fill"
      : "line.3.horizontal.decrease",
  );
  const show = (t: "debit" | "credit" | undefined) => {
    haptic("select");
    setType(t);
  };
  return (
    <>
      {IOS ? (
        <Stack.SearchBar
          ref={search}
          placement="stacked"
          placeholder="Note or category"
          autoCapitalize="none"
          hideWhenScrolling={false}
          onChangeText={(e) => setTyped(e.nativeEvent.text)}
          onCancelButtonPress={() => setTyped("")}
        />
      ) : null}
      <Stack.Toolbar placement="right">
        {bookMenu}
        <Stack.Toolbar.Button
          hidden={IOS}
          icon={tb_search}
          tintColor={c.foreground}
          accessibilityLabel={searching ? "Close search" : "Search"}
          onPress={() => {
            haptic("tap");
            setSearching((s) => !s);
            if (searching) setTyped("");
          }}
        />
        <Stack.Toolbar.Menu
          icon={tb_filter}
          tintColor={v.filtered ? c.primary : c.foreground}
          title="Show"
          accessibilityLabel="Filter"
        >
          <Stack.Toolbar.MenuAction
            isOn={!type}
            onPress={() => show(undefined)}
          >
            Everything
          </Stack.Toolbar.MenuAction>
          <Stack.Toolbar.MenuAction
            isOn={type === "debit"}
            onPress={() => show("debit")}
          >
            Expenses
          </Stack.Toolbar.MenuAction>
          <Stack.Toolbar.MenuAction
            isOn={type === "credit"}
            onPress={() => show("credit")}
          >
            Income
          </Stack.Toolbar.MenuAction>
          <Stack.Toolbar.MenuAction
            icon="xmark.circle"
            destructive
            hidden={!v.filtered}
            onPress={() => {
              setType(undefined);
              setCats([]);
              setTyped("");
              setSearching(false);
            }}
          >
            Clear filters
          </Stack.Toolbar.MenuAction>
        </Stack.Toolbar.Menu>
        {scanButton}
      </Stack.Toolbar>
    </>
  );
}

/**
 * Everything above the Transactions list (the nav bar holds the title,
 * search and Show: `TxnsToolbar`): the search field, the
 * period control, the headline total (or the scrubbed bar), the chart, the
 * dial, filter chips, the figures, categories and calendar.
 */
export function TxnsHeader({ v }: { v: TxnPeriod }) {
  const c = useColors();
  const {
    today,
    mode,
    offset,
    setOffset,
    type,
    cats,
    setCats,
    searching,
    typed,
    setTyped,
    q,
    setScrub,
    setCalShift,
    range,
    prev,
    calMonth,
    s,
    kind,
    main,
    before,
    chart,
    scrubbed,
    title,
    subtitle,
    pickBar,
    pickDay,
    changeMode,
    spentDays,
    calSpend,
    categories,
  } = v;
  return (
    <View style={styles.headerWrap}>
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

      <Segmented
        style={styles.segment}
        value={mode}
        options={MODES}
        onChange={changeMode}
      />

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
  headerWrap: { gap: 12, paddingBottom: 4 },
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
});
