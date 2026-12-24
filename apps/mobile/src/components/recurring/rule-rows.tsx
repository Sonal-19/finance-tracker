import { router } from "expo-router";
import { Text, View } from "react-native";

import { NativeButton } from "@/components/native/button";
import { EntityIcon, ListRow } from "@/components/ui";
import { formatAmount, formatDay, formatSignedAmount } from "@/lib/format";
import {
  frequencyLabel,
  type Invite,
  nextLabel,
  type Rule,
  useAnswerInvite,
  useDeleteRule,
  useRuleStatus,
} from "@/lib/recurring";
import { useColors } from "@/lib/theme";

import { styles } from "./rule-rows.styles";

export function RuleRow({ rule, first }: { rule: Rule; first: boolean }) {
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

export function InviteCard({ invite }: { invite: Invite }) {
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
