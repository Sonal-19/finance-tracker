import { router, Stack } from "expo-router";
import { Link } from "@/components/menu-link";
import { SymbolView } from "@/components/symbol";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { AccountNeeded } from "@/components/account-needed";
import { PullRefresh } from "@/components/pull-refresh";
import { Card, Empty, EntityIcon, SectionLabel, ui } from "@/components/ui";
import { formatAmount, formatDay, formatSignedAmount } from "@/lib/format";
import { haptic } from "@/lib/haptics";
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
    <Link href={`/recurring/edit?id=${rule.id}`} asChild>
      <Link.Trigger>
        <Pressable onPressIn={() => haptic("select")}>
          {({ pressed }) => (
            <View
              style={[
                styles.row,
                !first && {
                  borderTopWidth: StyleSheet.hairlineWidth,
                  borderTopColor: c.border,
                },
                pressed && { backgroundColor: c.border },
                (paused || ended) && { opacity: 0.55 },
              ]}
            >
              <View>
                <EntityIcon
                  icon={rule.category.icon}
                  color={rule.category.color}
                  size={40}
                />
                {rule.sharedFrom || rule.shares.length ? (
                  <View style={[styles.mark, { backgroundColor: c.card }]}>
                    <SymbolView
                      name="person.2.fill"
                      size={10}
                      tintColor={c.primary}
                    />
                  </View>
                ) : paused ? (
                  <View style={[styles.mark, { backgroundColor: c.card }]}>
                    <SymbolView
                      name="pause.fill"
                      size={9}
                      tintColor={c.muted}
                    />
                  </View>
                ) : null}
              </View>
              <View style={styles.text}>
                <Text
                  style={{ color: c.foreground, fontSize: 16 }}
                  numberOfLines={1}
                >
                  {rule.note || rule.category.name}
                </Text>
                <Text
                  style={{ color: c.muted, fontSize: 13 }}
                  numberOfLines={2}
                >
                  {sub}
                </Text>
              </View>
              <Text
                style={[
                  styles.amount,
                  { color: credit ? c.income : c.expense },
                ]}
              >
                {formatSignedAmount(rule.amount, rule.type)}
              </Text>
            </View>
          )}
        </Pressable>
      </Link.Trigger>
      <Link.Menu>
        <Link.MenuAction
          title="Edit"
          icon="pencil"
          onPress={() => router.push(`/recurring/edit?id=${rule.id}`)}
        />
        {ended ? null : (
          <Link.MenuAction
            title={paused ? "Resume" : "Pause"}
            icon={paused ? "play" : "pause"}
            onPress={() =>
              status.mutate({
                id: rule.id,
                status: paused ? "active" : "paused",
              })
            }
          />
        )}
        {rule.sharedFrom || ended ? null : (
          <Link.MenuAction
            title={rule.shares.length ? "Sharing" : "Share with people"}
            icon="person.2.badge.plus"
            onPress={() => router.push(`/recurring/share?id=${rule.id}`)}
          />
        )}
        <Link.MenuAction
          title="Delete"
          icon="trash"
          destructive
          onPress={() => remove(rule)}
        />
      </Link.Menu>
    </Link>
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
        <Pressable
          disabled={answer.isPending}
          onPress={() => answer.mutate({ id: invite.id, answer: "decline" })}
          style={({ pressed }) => [
            styles.pill,
            { backgroundColor: c.background, opacity: pressed ? 0.6 : 1 },
          ]}
        >
          <Text style={{ color: c.foreground, fontWeight: "600" }}>
            Decline
          </Text>
        </Pressable>
        <Pressable
          disabled={answer.isPending}
          onPress={() =>
            answer.mutate({
              id: invite.id,
              answer: "accept",
              categoryId: invite.suggestedCategoryId ?? undefined,
            })
          }
          style={({ pressed }) => [
            styles.pill,
            { backgroundColor: c.primary, opacity: pressed ? 0.8 : 1 },
          ]}
        >
          <Text style={{ color: c.onPrimary, fontWeight: "700" }}>
            Add to mine
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

/**
 * Recurring: rent, subscriptions, salary… posted on their date, with
 * reminders before. Touch and hold a rule for Pause / Share / Delete.
 */
function RecurringSigned() {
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
        <Card>
          {list.map((r, i) => (
            <RuleRow key={r.id} rule={r} first={i === 0} />
          ))}
        </Card>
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
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: c.background }}
        contentContainerStyle={ui.screen}
        refreshControl={
          <PullRefresh
            onRefresh={() => void Promise.all([q.refetch(), invites.refetch()])}
          />
        }
      >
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
              <Pressable
                onPress={() => router.push("/recurring/edit")}
                style={({ pressed }) => [
                  styles.cta,
                  { backgroundColor: c.primary, opacity: pressed ? 0.85 : 1 },
                ]}
              >
                <Text
                  style={{
                    color: c.onPrimary,
                    fontSize: 17,
                    fontWeight: "700",
                  }}
                >
                  Add recurring entry
                </Text>
              </Pressable>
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
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    minHeight: 60,
  },
  text: { flex: 1, gap: 2 },
  amount: { fontSize: 16, fontWeight: "600", fontVariant: ["tabular-nums"] },
  mark: {
    position: "absolute",
    right: -3,
    bottom: -3,
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },
  summary: { flexDirection: "row", gap: 10 },
  tile: { flex: 1, borderRadius: 16, padding: 14, gap: 4 },
  tileLabel: { fontSize: 13, fontWeight: "500" },
  tileValue: { fontSize: 22, fontWeight: "700", fontVariant: ["tabular-nums"] },
  invite: { borderRadius: 16, padding: 14, gap: 10 },
  inviteTop: { flexDirection: "row", gap: 12, alignItems: "center" },
  inviteButtons: { flexDirection: "row", gap: 8, justifyContent: "flex-end" },
  pill: { borderRadius: 999, paddingHorizontal: 16, paddingVertical: 9 },
  empty: {
    alignItems: "center",
    gap: 10,
    paddingVertical: 40,
    paddingHorizontal: 20,
  },
  emptyTitle: { fontSize: 20, fontWeight: "700" },
  emptyBody: { fontSize: 15, textAlign: "center", lineHeight: 21 },
  cta: {
    marginTop: 8,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 24,
  },
  foot: { fontSize: 13, marginHorizontal: 4, marginTop: 4 },
});
