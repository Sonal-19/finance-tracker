import { useMemo, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";

import { SymbolView } from "@/components/symbol";
import { Avatar } from "@/components/ui";
import { formatAmount } from "@/lib/format";
import { type PublicPerson, useReportSettlement } from "@/lib/public-links";
import { useColors } from "@/lib/theme";

import { ClaimCard } from "./claim-card";
import { monthLabel, Tile } from "./common";
import { Panel } from "./controls";
import { s } from "./link.styles";
import { PayCard } from "./pay-card";
import { BillRow, byMonth, first, GroupChip, PaymentRow } from "./person-parts";
import { st } from "./person-parts.styles";

export function SharedWithPerson({
  token,
  data,
}: {
  token: string;
  data: PublicPerson;
}) {
  const c = useColors();
  const { totals } = data;
  const owner = first(data.ownerName);
  const net = totals.net;
  const settled = Math.abs(net) < 1;
  const report = useReportSettlement(token, owner);
  const [groupId, setGroupId] = useState<number | null>(null);
  const shown = groupId
    ? data.activity.filter((a) => a.kind === "split" && a.group?.id === groupId)
    : data.activity;
  const months = useMemo(() => byMonth(shown), [shown]);

  return (
    <>
      <Panel>
        <View style={st.head}>
          <View style={st.avatars}>
            <Avatar name={data.ownerName} linked size={46} />
            <View style={[st.second, { borderColor: c.card }]}>
              <Avatar name={data.personName} size={46} />
            </View>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[s.h1, { color: c.foreground }]} numberOfLines={1}>
              {owner} & {first(data.personName)}
            </Text>
            <Text style={[s.muted, { color: c.muted }]}>
              Shared expenses · {totals.bills}{" "}
              {totals.bills === 1 ? "bill" : "bills"}
            </Text>
          </View>
        </View>
        {data.message ? (
          <Text style={{ color: c.foreground, fontSize: 15 }}>
            {data.message}
          </Text>
        ) : null}
        <View style={[st.balance, { backgroundColor: c.surface }]}>
          {settled ? (
            <View style={st.settled}>
              <SymbolView
                name="checkmark.circle.fill"
                size={20}
                tintColor={c.income}
              />
              <Text style={{ color: c.foreground, fontWeight: "600" }}>
                You're all settled up with {owner}
              </Text>
            </View>
          ) : (
            <>
              <Text style={[s.muted, { color: c.muted }]}>
                {net > 0 ? `You owe ${owner}` : `${owner} owes you`}
              </Text>
              <Text
                style={[
                  s.tabular,
                  st.big,
                  { color: net > 0 ? c.expense : c.income },
                ]}
              >
                {formatAmount(Math.abs(net))}
              </Text>
            </>
          )}
        </View>
        <View style={st.tiles}>
          <Tile label="Your share" value={totals.yourShare} />
          <Tile label="You paid" value={totals.youPaid} color={c.income} />
          <Tile label="You received" value={totals.youReceived} />
        </View>
      </Panel>

      {data.upi && net > 0 ? (
        <PayCard upi={data.upi} due={net} note="Shared expenses" />
      ) : null}

      {net > 0 || data.pendingClaims.length > 0 ? (
        <ClaimCard
          owner={owner}
          due={net > 0 ? net : null}
          pending={data.pendingClaims}
          blurb={`Already paid? Let ${owner} know. The balance updates once they confirm.`}
          fields={[
            {
              key: "reference",
              label: "UPI reference (optional)",
              hint: "The UTR / transaction ID from your app.",
              max: 40,
            },
            {
              key: "note",
              label: "Note (optional)",
              placeholder: "e.g. paid in cash",
              max: 120,
            },
          ]}
          busy={report.isPending}
          onSend={(amount, x) =>
            report.mutateAsync({
              amount,
              reference: x.reference ?? null,
              note: x.note ?? null,
            })
          }
        />
      ) : null}

      {data.groups.length > 1 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={st.chipsRow}
          contentContainerStyle={st.chips}
        >
          <GroupChip
            on={groupId === null}
            label="Everything"
            onPress={() => setGroupId(null)}
          />
          {data.groups.map((g) => (
            <GroupChip
              key={g.id}
              on={groupId === g.id}
              label={g.name}
              icon={g.icon}
              color={g.color}
              onPress={() => setGroupId(g.id)}
            />
          ))}
        </ScrollView>
      ) : null}

      <Text style={[s.h3, { color: c.foreground, marginTop: 4 }]}>History</Text>
      {months.length === 0 ? (
        <Text style={[s.muted, { color: c.muted, textAlign: "center" }]}>
          Nothing here yet
        </Text>
      ) : (
        months.map((m) => (
          <View
            key={m.month}
            style={[
              st.month,
              { backgroundColor: c.card, borderColor: c.border },
            ]}
          >
            <View
              style={[
                st.monthHead,
                {
                  borderColor: c.border,
                  borderBottomWidth: StyleSheet.hairlineWidth,
                },
              ]}
            >
              <Text style={[s.h3, { color: c.foreground }]}>
                {monthLabel(m.month)}
              </Text>
              {m.yourShare > 0 ? (
                <Text style={{ color: c.muted, fontSize: 12 }}>
                  your share{" "}
                  <Text
                    style={[
                      s.tabular,
                      { color: c.foreground, fontWeight: "700" },
                    ]}
                  >
                    {formatAmount(m.yourShare)}
                  </Text>
                </Text>
              ) : null}
            </View>
            {m.items.map((a, i) =>
              a.kind === "split" ? (
                <BillRow
                  key={a.key}
                  bill={a}
                  owner={owner}
                  running={!groupId}
                  first={i === 0}
                />
              ) : (
                <PaymentRow
                  key={a.key}
                  payment={a}
                  owner={owner}
                  running={!groupId}
                  first={i === 0}
                />
              ),
            )}
          </View>
        ))
      )}
      {data.truncated ? (
        <Text style={{ color: c.muted, fontSize: 12, textAlign: "center" }}>
          Showing the latest entries only. The balance above counts all of them.
        </Text>
      ) : null}
      <Text style={{ color: c.muted, fontSize: 12, textAlign: "center" }}>
        A read-only page from {owner}.
      </Text>
    </>
  );
}
