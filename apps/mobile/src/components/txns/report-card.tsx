import { withAlpha } from "$/lib/utils/theme";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";

import { StepButtons } from "@/components/native/step-buttons";
import { SymbolView } from "@/components/symbol";
import type { Highlight } from "@/components/txns/cards";
import { PeriodChart } from "@/components/txns/period-chart";
import { formatAmountShort } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { easeLayout } from "@/lib/motion";
import { dayLabel, dayOfMonth, monthShort, relativeLabel } from "@/lib/periods";
import { useRipple } from "@/lib/press";
import { useColors } from "@/lib/theme";

import { big, type TxnPeriod } from "./use-txn-period";

/**
 * The period on one card: which one it is with ‹ › to step through them,
 * its total (or the bar under the finger), how that compares with the period
 * before, and the chart.
 */
export function ReportCard({ v }: { v: TxnPeriod }) {
  const c = useColors();
  const ripple = useRipple({ borderless: true });
  const { today, mode, offset, setOffset, kind, chart, scrubbed, title } = v;
  const hasBars = !!chart && chart.bars.length > 1;
  const empty = hasBars && !chart.bars.some((b) => b.value > 0);
  const color = kind === "expense" ? c.expense : c.income;
  return (
    <Animated.View
      layout={easeLayout}
      style={[styles.card, { backgroundColor: c.card }]}
    >
      <View style={styles.top}>
        <View style={styles.flex}>
          <Text
            style={[styles.title, { color: c.foreground }]}
            numberOfLines={1}
          >
            {title}
          </Text>
          {/* Away from now: one tap back to it. */}
          {mode !== "all" && offset !== 0 ? (
            <Pressable
              android_ripple={ripple}
              onPress={() => {
                haptic("tap");
                setOffset(0);
              }}
              accessibilityRole="button"
              hitSlop={8}
              style={styles.now}
            >
              <SymbolView
                name="arrow.uturn.forward"
                size={12}
                tintColor={c.primary}
              />
              <Text style={[styles.nowText, { color: c.primary }]}>
                Back to {relativeLabel(mode, 0)?.toLowerCase()}
              </Text>
            </Pressable>
          ) : v.subtitle ? (
            <Text style={[styles.sub, { color: c.muted }]} numberOfLines={1}>
              {v.subtitle}
            </Text>
          ) : null}
        </View>
        {mode !== "all" ? (
          <StepButtons
            prevLabel="Previous"
            nextLabel="Next"
            color={c.foreground}
            canNext={offset < 0}
            onPrev={() => setOffset(offset - 1)}
            onNext={() => setOffset(Math.min(0, offset + 1))}
          />
        ) : null}
      </View>

      <View accessibilityLiveRegion="polite">
        <Text style={[styles.sub, { color: c.muted }]}>
          {scrubbed
            ? chart?.unit === "month"
              ? `${monthShort(`${scrubbed.key}-01`)} ${scrubbed.key.slice(0, 4)}`
              : dayLabel(scrubbed.key, today)
            : kind === "expense"
              ? "Spent"
              : "Received"}
        </Text>
        <Animated.Text
          key={scrubbed ? "scrub" : `${mode}${offset}`}
          entering={scrubbed ? undefined : FadeIn.duration(220)}
          style={[styles.amount, { color: scrubbed ? color : c.foreground }]}
          numberOfLines={1}
          adjustsFontSizeToFit
        >
          {big(scrubbed ? scrubbed.value : v.main)}
        </Animated.Text>
        {/* Always there while scrubbing, so the chart doesn't jump. */}
        {v.prev && v.s?.previous ? (
          <Compare
            main={v.main}
            before={v.before}
            kind={kind}
            label={v.prev.label}
          />
        ) : null}
      </View>

      {empty ? (
        <View style={styles.none}>
          <SymbolView name="chart.bar" size={22} tintColor={c.muted} />
          <Text style={[styles.sub, { color: c.muted }]}>
            No {kind === "expense" ? "spending" : "income"} yet
          </Text>
        </View>
      ) : hasBars ? (
        <PeriodChart
          bars={chart.bars}
          color={color}
          background={c.card}
          average={chart.avg}
          onScrub={v.setScrub}
          onPick={v.pickBar}
        />
      ) : null}
    </Animated.View>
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
  if (before <= 0 || main === before)
    return (
      <Text style={[styles.compare, { color: c.muted }]}>
        {before > 0 ? `Same as ${label}` : `Nothing in ${label} to compare`}
      </Text>
    );
  const up = main > before;
  // Spending more is the bad direction, earning more the good one.
  const tint = (kind === "expense" ? up : !up) ? c.expense : c.income;
  const pct = Math.round((Math.abs(main - before) / before) * 100);
  return (
    <View style={styles.compareRow}>
      <View style={[styles.badge, { backgroundColor: withAlpha(tint, 0.14) }]}>
        <SymbolView
          name={up ? "arrow.up.right" : "arrow.down.right"}
          size={11}
          weight="bold"
          tintColor={tint}
        />
        <Text style={[styles.badgeText, { color: tint }]}>{pct}%</Text>
      </View>
      <Text
        style={[styles.compare, styles.flex, { color: c.muted }]}
        numberOfLines={1}
      >
        {up ? "more" : "less"} than {label} ({formatAmountShort(before)})
      </Text>
    </View>
  );
}

/** The period's highlights, only the ones that say something. */
export function highlightsOf(v: TxnPeriod): Highlight[] {
  const { biggest, perDay, usual, quietDays } = v.highlights;
  const count = v.s?.totals.count ?? 0;
  const spent = v.kind === "expense";
  const out: Highlight[] = [];
  if (biggest)
    out.push({
      title: "Biggest day",
      icon: "flame.fill",
      value: formatAmountShort(biggest.value),
      sub: dayLabel(biggest.date, v.today),
      onPress: () => v.pickBar(biggest.date),
    });
  if (perDay > 0)
    out.push({
      title: "Daily average",
      icon: "calendar.day.timeline.left",
      value: formatAmountShort(perDay),
      sub:
        biggest && usual !== null && usual > 0
          ? `${formatAmountShort(usual)} without ${dayOfMonth(biggest.date)} ${monthShort(biggest.date)}`
          : undefined,
    });
  if (spent && quietDays !== null)
    out.push({
      title: "No-spend days",
      icon: "checkmark.circle",
      value: String(quietDays),
      sub: `of ${v.spentDays} so far`,
    });
  out.push({
    title: "Entries",
    icon: "list.bullet",
    value: String(count),
    // Both sides are counted when nothing is filtered: no average then.
    sub: v.type
      ? `${formatAmountShort(v.main / Math.max(1, count))} each on average`
      : `in ${v.categories.length} ${v.categories.length === 1 ? "category" : "categories"}`,
  });
  return out;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: {
    marginHorizontal: 16,
    borderRadius: 22,
    padding: 16,
    gap: 14,
    borderCurve: "continuous",
  },
  top: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 44 },
  title: { fontSize: 20, fontWeight: "700" },
  sub: { fontSize: 14, fontWeight: "500" },
  now: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    alignSelf: "flex-start",
    marginTop: 2,
  },
  nowText: { fontSize: 14, fontWeight: "600" },
  amount: {
    fontSize: 40,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
    letterSpacing: -0.5,
  },
  compareRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 4,
  },
  compare: { fontSize: 14 },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  badgeText: { fontSize: 13, fontWeight: "700" },
  none: {
    height: 110,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
});
