import { useMemo, useState } from "react";
import { ScrollView, Text, View } from "react-native";

import { SymbolView } from "@/components/symbol";
import { EntityIcon } from "@/components/ui";
import { formatAmount } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { type PublicBook, useReportPayment } from "@/lib/public-links";
import { useColors } from "@/lib/theme";

import { Chip, MonthCard, Preview } from "./book-parts";
import { st } from "./book-parts.styles";
import { groupByDay, periodCategories, periodLabel, ymd } from "./book-periods";
import { ClaimCard } from "./claim-card";
import { Tile } from "./common";
import { Panel } from "./controls";
import { s } from "./link.styles";
import { PayCard } from "./pay-card";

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
