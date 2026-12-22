import { router, Stack } from "expo-router";
import { ScrollView, StyleSheet, Text, View } from "react-native";

import { AccountNeeded } from "@/components/account-needed";
import { pageMorph } from "@/components/morph";
import { NativeButton } from "@/components/native/button";
import { PageTitle, usePageScroll } from "@/components/page-title";
import { PullRefresh } from "@/components/pull-refresh";
import { SymbolView } from "@/components/symbol";
import {
  Empty,
  EntityIcon,
  ListRow,
  RowCard,
  SectionLabel,
  ui,
} from "@/components/ui";
import { formatAmount, formatDay, formatSignedAmount } from "@/lib/format";
import {
  frequencyLabel,
  type Invite,
  nextLabel,
  perMonth,
  type Rule,
  useAnswerInvite,
  useDeleteRule,
  useRecurring,
  useRecurringInvites,
  useRuleStatus,
} from "@/lib/recurring";
import { useIsGuest } from "@/lib/session";
import { useColors } from "@/lib/theme";
import { useToolbarIcon } from "@/lib/toolbar-icons";

function RuleRow({ rule, first }: { rule: Rule; first: boolean }) {
  const c = useColors();
  const status = useRuleStatus();
  const remove = useDeleteRule();
  const credit = rule.type === "credit";
  const ended = rule.status === "completed";
  const paused = rule.status === "paused";
  const accepted = rule.shares.filter((s) => s.status === "accepted").length;
  const invited = rule.shares.filter((s) => s.status === "pending").length;
  const sub = [
    frequencyLabel(rule.frequency),
    ended ? "Ended" : paused ? "Paused" : `next ${nextLabel(rule.nextRunDate)}`,
    rule.endDate && !ended ? `until ${formatDay(rule.endDate)}` : null,
    rule.sharedFrom ? `from ${rule.sharedFrom.ownerName}` : null,
    accepted ? `shared with ${accepted}` : null,
    invited ? `${invited} invited` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <ListRow
      first={first}
      lead={{
        icon: rule.category.icon,
        color: rule.category.color,
        size: 40,
        mark:
          rule.sharedFrom || rule.shares.length
            ? "person.2.fill"
            : paused
              ? "pause.fill"
              : undefined,
      }}
      title={rule.note || rule.category.name}
      subtitle={sub}
      value={{
        text: formatSignedAmount(rule.amount, rule.type),
        color: credit ? c.income : c.expense,
      }}
      dim={paused || ended}
      pushHref={`/recurring/edit?id=${rule.id}`}
      menu={[
        {
          title: "Edit",
          icon: "pencil",
          onPress: () => router.push(`/recurring/edit?id=${rule.id}`),
        },
        !ended && {
          title: paused ? "Resume" : "Pause",
          icon: paused ? "play" : "pause",
          onPress: () =>
            status.mutate({
              id: rule.id,
              status: paused ? "active" : "paused",
            }),
        },
        !rule.sharedFrom &&
          !ended && {
            title: rule.shares.length ? "Sharing" : "Share with people",
            icon: "person.2.badge.plus",
            onPress: () => router.push(`/recurring/share?id=${rule.id}`),
          },
        {
          title: "Delete",
          icon: "trash",
          destructive: true,
          onPress: () => remove(rule),
        },
      ]}
    />
  );
}

function InviteCard({ invite }: { invite: Invite }) {
  const c = useColors();
  const answer = useAnswerInvite();
  return (
    <View style={[styles.invite, { backgroundColor: c.card }]}>
      <View style={styles.inviteTop}>
        <EntityIcon
          icon={invite.category.icon}
          color={invite.category.color}
          size={40}
        />
        <View style={styles.text}>
          <Text
            style={{ color: c.foreground, fontSize: 16, fontWeight: "600" }}
          >
            {invite.rule.note || invite.category.name}
          </Text>
          <Text style={{ color: c.muted, fontSize: 13 }}>
            {invite.ownerName}
            {invite.ownerUsername ? ` (@${invite.ownerUsername})` : ""} shares
            it with you · {frequencyLabel(invite.rule.frequency)} · next{" "}
            {nextLabel(invite.rule.nextRunDate)}
          </Text>
        </View>
      </View>
      <Text style={{ color: c.foreground, fontSize: 15 }}>
        Your part:{" "}
        <Text style={{ fontWeight: "700" }}>{formatAmount(invite.amount)}</Text>
        <Text style={{ color: c.muted }}>
          {" "}
          of {formatAmount(invite.rule.amount)}
        </Text>
      </Text>
      <View style={styles.inviteButtons}>
        <NativeButton
          variant="glass"
          size="regular"
          color={c.foreground}
          label="Decline"
          disabled={answer.isPending}
          onPress={() => answer.mutate({ id: invite.id, answer: "decline" })}
        />
        <NativeButton
          size="regular"
          label="Add to mine"
          disabled={answer.isPending}
          onPress={() =>
            answer.mutate({
              id: invite.id,
              answer: "accept",
              categoryId: invite.suggestedCategoryId ?? undefined,
            })
          }
        />
      </View>
    </View>
  );
}

/**
 * Recurring: rent, subscriptions, salary… posted on their date, with
 * reminders before. Touch and hold a rule for Pause / Share / Delete.
 */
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
  // Due in the next 7 days.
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
        {/* The card has its own title. */}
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

const styles = StyleSheet.create({
  text: { flex: 1, gap: 2 },
  summary: { flexDirection: "row", gap: 10 },
  tile: { flex: 1, borderRadius: 16, padding: 14, gap: 4 },
  tileLabel: { fontSize: 13, fontWeight: "500" },
  tileValue: { fontSize: 22, fontWeight: "700", fontVariant: ["tabular-nums"] },
  invite: { borderRadius: 16, padding: 14, gap: 10 },
  inviteTop: { flexDirection: "row", gap: 12, alignItems: "center" },
  inviteButtons: { flexDirection: "row", gap: 8, justifyContent: "flex-end" },
  empty: {
    alignItems: "center",
    gap: 10,
    paddingVertical: 40,
    paddingHorizontal: 20,
  },
  emptyTitle: { fontSize: 20, fontWeight: "700" },
  emptyBody: { fontSize: 15, textAlign: "center", lineHeight: 21 },
  cta: { alignSelf: "center", marginTop: 8 },
  foot: { fontSize: 13, marginHorizontal: 4, marginTop: 4 },
});
