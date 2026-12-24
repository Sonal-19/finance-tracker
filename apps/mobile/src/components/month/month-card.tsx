import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { StepButtons } from "@/components/native/step-buttons";
import type { Highlight } from "@/components/txns/cards";
import { Compare } from "@/components/txns/report-card";
import { big } from "@/components/txns/use-txn-period";
import { formatAmountShort } from "@/lib/format";
import { monthShort } from "@/lib/periods";

import { SpendChart } from "./spend-chart";
import type { MonthState } from "./use-month";

export function MonthCard({ v }: { v: MonthState }) {
  const { c, line, lastLine, running, spent, prev, range } = v;
  const [scrub, setScrub] = useState<number | null>(null);
  const [was, setWas] = useState(range.from);
  if (was !== range.from) {
    setWas(range.from);
    setScrub(null);
  }
  const month = monthShort(range.from);
  const lastMonth = monthShort(prev.from);
  const on = scrub !== null;
  const shown = on ? line[scrub] : spent;
  const then = on ? lastLine[scrub] : undefined;
  const legend = (color: string, label: string) => (
    <View style={styles.key}>
      <View style={[styles.swatch, { backgroundColor: color }]} />
      <Text style={[styles.sub, { color: c.muted }]}>{label}</Text>
    </View>
  );
  return (
    <View style={[styles.card, { backgroundColor: c.card }]}>
      <View style={styles.top}>
        <View style={styles.flex}>
          <Text style={[styles.sub, { color: c.muted }]}>
            {on
              ? `By ${scrub + 1} ${month}`
              : running
                ? "Spent so far"
                : "Spent"}
          </Text>
          <Text
            style={[styles.amount, { color: c.foreground }]}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {shown === undefined ? "—" : big(shown)}
          </Text>
        </View>
        <StepButtons
          prevLabel="Previous month"
          nextLabel="Next month"
          color={c.foreground}
          canNext={v.offset < 0}
          onPrev={() => v.go(v.offset - 1)}
          onNext={() => v.go(v.offset + 1)}
        />
      </View>
      {on ? (
        <Text style={[styles.sub, { color: c.muted }]}>
          {then === undefined
            ? `No such day in ${lastMonth}`
            : `${formatAmountShort(then)} by ${scrub + 1} ${lastMonth}`}
        </Text>
      ) : v.byNow !== null && v.s ? (
        <Compare
          main={spent}
          before={v.byNow}
          kind="expense"
          label={prev.label}
        />
      ) : null}
      {line.at(-1) || lastLine.at(-1) ? (
        <>
          <SpendChart
            line={line}
            lastLine={lastLine}
            days={v.daysInMonth}
            forecast={v.forecast?.total ?? null}
            scrub={scrub}
            onScrub={setScrub}
          />
          <View style={styles.legend}>
            {legend(c.primary, month)}
            {legend(c.muted, lastMonth)}
          </View>
        </>
      ) : null}
    </View>
  );
}

export function monthHighlights(v: MonthState): Highlight[] {
  const { forecast, budget, spent, line, daysInMonth, running } = v;
  const out: Highlight[] = [];
  if (forecast)
    out.push({
      title: "By month end",
      icon: "chart.line.uptrend.xyaxis",
      value: formatAmountShort(forecast.total),
      sub: budget
        ? forecast.total > budget
          ? `${formatAmountShort(forecast.total - budget)} over budget`
          : `${formatAmountShort(budget - forecast.total)} under budget`
        : forecast.skippedOneOffs
          ? "One-off big days left out"
          : "At your daily pace",
    });
  if (spent > 0)
    out.push({
      title: "Daily average",
      icon: "calendar.day.timeline.left",
      value: formatAmountShort(spent / Math.max(1, line.length)),
      sub: `over ${line.length} ${line.length === 1 ? "day" : "days"}`,
    });
  if (running && budget && budget > spent) {
    const left = daysInMonth - line.length + 1;
    out.push({
      title: "Left to spend",
      icon: "creditcard",
      value: formatAmountShort(budget - spent),
      sub: `${formatAmountShort((budget - spent) / left)} a day`,
    });
  }
  return out;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: {
    marginHorizontal: 16,
    borderRadius: 22,
    padding: 16,
    gap: 12,
    borderCurve: "continuous",
  },
  top: { flexDirection: "row", alignItems: "center", gap: 12 },
  sub: { fontSize: 14, fontWeight: "500", fontVariant: ["tabular-nums"] },
  amount: {
    fontSize: 38,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
    letterSpacing: -0.5,
  },
  legend: { flexDirection: "row", gap: 16 },
  key: { flexDirection: "row", alignItems: "center", gap: 6 },
  swatch: { width: 12, height: 3, borderRadius: 2 },
});
