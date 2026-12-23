import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { SymbolView } from "@/components/symbol";
import { Avatar, EntityIcon } from "@/components/ui";
import { CURRENCY_SYMBOL, formatAmount, formatDay } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { rippleClip, useRipple } from "@/lib/press";
import { type PublicPerson, useReportSettlement } from "@/lib/public-links";
import { useColors } from "@/lib/theme";

import { ClaimCard, monthLabel, Panel, PayCard, s, Tile } from "./common";

// Everything someone split with one person, shared by link (`/p/<token>`),
// the native twin of the web's `routes/p.$token.tsx`.

type Activity = PublicPerson["activity"][number];
type Bill = Extract<Activity, { kind: "split" }>;
type Payment = Extract<Activity, { kind: "settlement" }>;

const first = (name: string) => name.split(" ")[0] ?? name;

const METHODS: Record<string, string> = {
  equal: "equally",
  exact: `by exact ${CURRENCY_SYMBOL}`,
  percent: "by %",
  shares: "by shares",
};

function byMonth(items: Activity[]) {
  const months: { month: string; yourShare: number; items: Activity[] }[] = [];
  for (const a of items) {
    const month = a.date.slice(0, 7);
    let m = months[months.length - 1];
    if (m?.month !== month) {
      m = { month, yourShare: 0, items: [] };
      months.push(m);
    }
    m.items.push(a);
    if (a.kind === "split") m.yourShare += a.yourShare;
  }
  return months;
}

/** "you owe ₹X" / "owes you ₹X" / "settled" for a running balance. */
function balanceText(n: number, owner: string) {
  if (Math.abs(n) < 1) return "settled";
  return n > 0
    ? `you owe ${formatAmount(n)}`
    : `${owner} owes you ${formatAmount(-n)}`;
}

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

function GroupChip({
  on,
  label,
  icon,
  color,
  onPress,
}: {
  on: boolean;
  label: string;
  icon?: string | null;
  color?: string | null;
  onPress: () => void;
}) {
  const c = useColors();
  const ripple = useRipple();
  return (
    <Pressable
      android_ripple={ripple}
      onPress={() => {
        haptic("select");
        onPress();
      }}
      style={[
        rippleClip,
        st.chip,
        {
          borderColor: on ? c.primary : c.border,
          backgroundColor: on ? c.primary : c.card,
          paddingLeft: icon !== undefined ? 4 : 12,
        },
      ]}
    >
      {icon !== undefined ? (
        <EntityIcon icon={icon} color={color} size={24} />
      ) : null}
      <Text style={{ color: on ? c.onPrimary : c.foreground, fontSize: 14 }}>
        {label}
      </Text>
    </Pressable>
  );
}

function BillRow({
  bill,
  owner,
  running,
  first: isFirst,
}: {
  bill: Bill;
  owner: string;
  running: boolean;
  first: boolean;
}) {
  const c = useColors();
  const ripple = useRipple();
  const [open, setOpen] = useState(false);
  const effect =
    bill.effect > 0
      ? { text: `+${formatAmount(bill.effect)} you owe`, color: c.expense }
      : bill.effect < 0
        ? {
            text: `${formatAmount(-bill.effect)} ${owner} owes you`,
            color: c.income,
          }
        : {
            text:
              bill.agreement === "awaiting"
                ? "doesn't count yet: you haven't agreed to it"
                : `not between you and ${owner}`,
            color: c.muted,
          };
  return (
    <View
      style={
        !isFirst && {
          borderTopWidth: StyleSheet.hairlineWidth,
          borderColor: c.border,
        }
      }
    >
      <Pressable
        android_ripple={ripple}
        onPress={() => {
          haptic("select");
          setOpen((o) => !o);
        }}
        style={({ pressed }) => [
          st.row,
          pressed && !ripple && { backgroundColor: c.surface },
        ]}
        accessibilityState={{ expanded: open }}
      >
        {bill.category ? (
          <EntityIcon icon={bill.category.icon} color={bill.category.color} />
        ) : (
          <View style={[st.roundIcon, { backgroundColor: c.accent }]}>
            <SymbolView
              name="receipt.fill"
              size={17}
              tintColor={c.accentText}
            />
          </View>
        )}
        <View style={{ flex: 1 }}>
          <Text
            style={{ color: c.foreground, fontWeight: "500" }}
            numberOfLines={1}
          >
            {bill.description}
          </Text>
          <Text style={{ color: c.muted, fontSize: 12 }} numberOfLines={1}>
            {[
              formatDay(bill.date.slice(0, 10)),
              `${bill.paidBy.kind === "you" ? "You" : bill.paidBy.name} paid ${formatAmount(bill.total)}`,
              bill.group?.name,
            ]
              .filter(Boolean)
              .join(" · ")}
          </Text>
          <Text
            style={[s.tabular, { color: effect.color, fontSize: 12 }]}
            numberOfLines={1}
          >
            {effect.text}
          </Text>
        </View>
        <View style={{ alignItems: "flex-end" }}>
          <Text style={[s.tabular, { color: c.foreground, fontWeight: "600" }]}>
            {formatAmount(bill.yourShare)}
          </Text>
          <Text style={{ color: c.muted, fontSize: 11 }}>your share</Text>
        </View>
        <SymbolView
          name={open ? "chevron.up" : "chevron.down"}
          size={13}
          tintColor={c.muted}
        />
      </Pressable>
      {open ? (
        <View style={[st.detail, { backgroundColor: c.surface }]}>
          <Text style={{ color: c.muted, fontSize: 12 }}>
            {[
              `${bill.people} ${bill.people === 1 ? "person" : "people"}`,
              METHODS[bill.method] && `split ${METHODS[bill.method]}`,
              bill.category?.name,
            ]
              .filter(Boolean)
              .join(" · ")}
          </Text>
          {bill.shares.map((sh) => (
            <View key={`${sh.name}-${sh.amount}`} style={st.share}>
              <Text
                style={{
                  color: c.foreground,
                  flex: 1,
                  fontWeight: sh.who === "you" ? "700" : "400",
                }}
                numberOfLines={1}
              >
                {sh.name}
              </Text>
              <Text
                style={[
                  s.tabular,
                  {
                    color: c.foreground,
                    fontWeight: sh.who === "you" ? "700" : "400",
                  },
                ]}
              >
                {formatAmount(sh.amount)}
              </Text>
            </View>
          ))}
          {bill.note ? (
            <Text style={{ color: c.muted, fontSize: 12 }}>{bill.note}</Text>
          ) : null}
          {running ? (
            <Text style={{ color: c.muted, fontSize: 12 }}>
              Balance after this: {balanceText(bill.balanceAfter, owner)}
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

function PaymentRow({
  payment,
  owner,
  running,
  first: isFirst,
}: {
  payment: Payment;
  owner: string;
  running: boolean;
  first: boolean;
}) {
  const c = useColors();
  const youPaid = payment.direction === "you_paid";
  return (
    <View
      style={[
        st.row,
        !isFirst && {
          borderTopWidth: StyleSheet.hairlineWidth,
          borderColor: c.border,
        },
      ]}
    >
      <View style={[st.roundIcon, { backgroundColor: c.surface }]}>
        <SymbolView name="banknote.fill" size={17} tintColor={c.income} />
      </View>
      <View style={{ flex: 1 }}>
        <Text
          style={{ color: c.foreground, fontWeight: "500" }}
          numberOfLines={1}
        >
          {youPaid ? `You paid ${owner}` : `${owner} paid you`}
        </Text>
        <Text style={{ color: c.muted, fontSize: 12 }} numberOfLines={1}>
          {[
            formatDay(payment.date.slice(0, 10)),
            payment.note,
            payment.status === "pending" &&
              `waiting for ${youPaid ? owner : "you"} to confirm`,
            running && balanceText(payment.balanceAfter, owner),
          ]
            .filter(Boolean)
            .join(" · ")}
        </Text>
      </View>
      <Text
        style={[
          s.tabular,
          {
            color: payment.status === "pending" ? c.muted : c.income,
            fontWeight: "600",
          },
        ]}
      >
        {formatAmount(payment.amount)}
      </Text>
    </View>
  );
}

const st = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", gap: 14 },
  avatars: { flexDirection: "row" },
  second: { marginLeft: -12, borderWidth: 2, borderRadius: 26 },
  balance: { borderRadius: 16, padding: 16, alignItems: "center", gap: 2 },
  settled: { flexDirection: "row", alignItems: "center", gap: 8 },
  big: { fontSize: 32, fontWeight: "700" },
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
    minHeight: 34,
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
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  roundIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  detail: { paddingHorizontal: 16, paddingVertical: 10, gap: 6 },
  share: { flexDirection: "row", gap: 12 },
});
