import { router, Stack } from "expo-router";
import { ScrollView, Text, View } from "react-native";

import { AccountNeeded } from "@/components/account-needed";
import { pageMorph } from "@/components/morph";
import { NativeButton } from "@/components/native/button";
import { PageTitle, usePageScroll } from "@/components/page-title";
import { PullRefresh } from "@/components/pull-refresh";
import { InviteCard, RuleRow } from "@/components/recurring/rule-rows";
import { styles } from "@/components/recurring/rule-rows.styles";
import { SymbolView } from "@/components/symbol";
import { Empty, RowCard, SectionLabel, ui } from "@/components/ui";
import { formatAmount } from "@/lib/format";
import {
  nextLabel,
  perMonth,
  type Rule,
  useRecurring,
  useRecurringInvites,
} from "@/lib/recurring";
import { useIsGuest } from "@/lib/session";
import { useColors } from "@/lib/theme";
import { useToolbarIcon } from "@/lib/toolbar-icons";

function RecurringSigned() {
  const page = usePageScroll();
  const c = useColors();
  const tb_plus = useToolbarIcon("plus");
  const q = useRecurring();
  const invites = useRecurringInvites();
  const rules = q.data ?? [];
  const active = rules.filter((r) => r.status === "active");
  const paused = rules.filter((r) => r.status === "paused");
  const ended = rules.filter((r) => r.status === "completed");
  const monthly = (type: "debit" | "credit") =>
    Math.round(
      active
        .filter((r) => r.type === type)
        .reduce((s, r) => s + perMonth(r.amount, r.frequency), 0),
    );
  const out = monthly("debit");
  const inc = monthly("credit");
  const soon = active.filter((r) => {
    const l = nextLabel(r.nextRunDate);
    return l === "Today" || l === "Tomorrow" || l.startsWith("in ");
  });

  const section = (title: string, list: Rule[]) =>
    list.length ? (
      <>
        <SectionLabel>{title}</SectionLabel>
        <RowCard>
          {list.map((r, i) => (
            <RuleRow key={r.id} rule={r} first={i === 0} />
          ))}
        </RowCard>
      </>
    ) : null;

  return (
    <>
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Button
          icon={tb_plus}
          accessibilityLabel="New recurring entry"
          onPress={() => router.push("/recurring/edit")}
        />
      </Stack.Toolbar>
      <ScrollView
        {...page.scroll}
        style={{ backgroundColor: c.background }}
        contentContainerStyle={[ui.screen, page.padTop]}
        refreshControl={
          <PullRefresh
            onRefresh={() => void Promise.all([q.refetch(), invites.refetch()])}
          />
        }
      >
        <PageTitle title={"Recurring"} morph={pageMorph("recurring")} />
        {active.length ? (
          <View style={styles.summary}>
            <View style={[styles.tile, { backgroundColor: c.card }]}>
              <Text style={[styles.tileLabel, { color: c.muted }]}>
                Goes out a month
              </Text>
              <Text style={[styles.tileValue, { color: c.expense }]}>
                {formatAmount(out)}
              </Text>
            </View>
            <View style={[styles.tile, { backgroundColor: c.card }]}>
              <Text style={[styles.tileLabel, { color: c.muted }]}>
                Comes in a month
              </Text>
              <Text style={[styles.tileValue, { color: c.income }]}>
                {formatAmount(inc)}
              </Text>
            </View>
          </View>
        ) : null}

        {invites.data?.length ? (
          <>
            <SectionLabel>SHARED WITH YOU</SectionLabel>
            {invites.data.map((i) => (
              <InviteCard key={i.id} invite={i} />
            ))}
          </>
        ) : null}

        {section("DUE THIS WEEK", soon)}
        {section(
          "ACTIVE",
          active.filter((r) => !soon.includes(r)),
        )}
        {section("PAUSED", paused)}
        {section("ENDED", ended)}

        {!rules.length ? (
          q.isPending ? (
            <Empty>Loading…</Empty>
          ) : q.error ? (
            <Empty>{q.error.message}</Empty>
          ) : (
            <View style={styles.empty}>
              <SymbolView
                name="arrow.triangle.2.circlepath.circle.fill"
                size={56}
                tintColor={c.primary}
              />
              <Text style={[styles.emptyTitle, { color: c.foreground }]}>
                Nothing recurring yet
              </Text>
              <Text style={[styles.emptyBody, { color: c.muted }]}>
                Rent, subscriptions, EMIs, salary: add them once and they're
                recorded on their date, with a reminder before.
              </Text>
              <NativeButton
                label="Add recurring entry"
                symbol="plus"
                onPress={() => router.push("/recurring/edit")}
                style={styles.cta}
              />
            </View>
          )
        ) : (
          <Text style={[styles.foot, { color: c.muted }]}>
            Entries are added on their date, even when the app is closed. Touch
            and hold one to pause, share or delete it.
          </Text>
        )}
      </ScrollView>
    </>
  );
}

export default function RecurringScreen() {
  if (useIsGuest())
    return (
      <>
        <Stack.Screen options={{ title: "" }} />
        <AccountNeeded
          symbol="arrow.triangle.2.circlepath"
          title="Recurring"
          body="Rent, subscriptions and salary, recorded on their date by the server with reminders before. Recurring needs a free account."
          points={[
            "Daily, weekly, monthly or yearly",
            "Reminders days before, at your time",
            "Share a bill like rent with people you split with",
          ]}
        />
      </>
    );
  return <RecurringSigned />;
}
