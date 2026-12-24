import { useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { Alert, Pressable, ScrollView } from "react-native";

import { ClaimList, LinkList } from "@/components/link-list";
import { personMorph } from "@/components/morph";
import { ActionButton } from "@/components/native/action-button";
import { usePageScroll } from "@/components/page-title";
import { PersonAvatar } from "@/components/person-avatar";
import { PullRefresh } from "@/components/pull-refresh";
import { NeedsYou } from "@/components/split/needs-you";
import { paymentStatusText } from "@/components/split/note";
import { SplitHero } from "@/components/split/split-hero";
import { SplitModePicker } from "@/components/split/split-mode";
import { Empty, ListRow, RowCard, SectionLabel, ui } from "@/components/ui";
import { imageSource } from "@/lib/attachments";
import { formatAmount, formatDay } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import {
  personLinkUrl,
  useDeleteLink,
  usePersonClaims,
  usePersonLinks,
} from "@/lib/links";
import { useOutbox } from "@/lib/outbox";
import { IOS } from "@/lib/platform";
import { useMe } from "@/lib/queries";
import {
  type Activity,
  chatKeyFor,
  sendReminder,
  useDeletePerson,
  usePeople,
  usePerson,
} from "@/lib/split";
import { useColors } from "@/lib/theme";
import { useToolbarIcon } from "@/lib/toolbar-icons";

/** One person: the balance, every bill and payment between you, actions. */
export default function PersonScreen() {
  const page = usePageScroll();
  const c = useColors();
  const tb_ellipsis = useToolbarIcon("ellipsis");
  const tb_share = useToolbarIcon("square.and.arrow.up");
  const id = Number(useLocalSearchParams<{ id: string }>().id);
  const q = usePerson(id);
  // The list's balance already counts payments still waiting to sync.
  const listed = usePeople().data?.find((p) => p.id === id);
  const me = useMe();
  const qc = useQueryClient();
  const remove = useDeletePerson();
  const links = usePersonLinks();
  const claims = usePersonClaims(id);
  const delLink = useDeleteLink("person");
  const pending = useOutbox((s) => s.ops).filter(
    (o) =>
      (o.kind === "settlement.create" && o.body.personId === id) ||
      (o.kind === "split.create" &&
        (o.body.paidByPersonId === id ||
          o.body.participants.some((p) => p.personId === id))),
  );

  const person = q.data?.person ?? listed;
  const net = listed?.balance.net ?? q.data?.balance.net ?? 0;
  const settled = Math.abs(net) < 1;
  const key = person ? chatKeyFor(person) : null;

  const confirmRemove = () => {
    if (!person) return;
    Alert.alert(
      `Remove ${person.name}?`,
      "Only people with no bills or payments can be removed.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Remove",
          style: "destructive",
          onPress: () => remove.mutate(id, { onSuccess: () => router.back() }),
        },
      ],
    );
  };

  const row = (a: Activity, i: number) => {
    const effect = a.effect;
    const value =
      Math.abs(effect) < 1
        ? { text: "—", color: c.muted }
        : {
            text: `${effect > 0 ? "+" : "−"}${formatAmount(Math.abs(effect))}`,
            color: effect > 0 ? c.income : c.expense,
          };
    if (a.kind === "settlement") {
      const s = a.settlement;
      const shot = s.attachments?.[0];
      return (
        <ListRow
          key={a.key}
          first={i === 0}
          symbol={
            s.direction === "received"
              ? "arrow.down.circle.fill"
              : "arrow.up.circle.fill"
          }
          title={
            s.direction === "received"
              ? `They paid ${formatAmount(s.amount)}`
              : `You paid ${formatAmount(s.amount)}`
          }
          subtitle={[
            paymentStatusText(
              s.status,
              s.recordedBy === "them" ? "you" : "them",
            ),
            formatDay(a.date),
            s.recordedBy === "them" ? "Recorded by them" : null,
            s.note,
          ]
            .filter(Boolean)
            .join(" · ")}
          value={value}
          marks={shot ? ["paperclip"] : undefined}
          right={
            shot && IOS ? (
              // Its own target: the row opens the payment, this the photo.
              <Pressable
                accessibilityRole="imagebutton"
                accessibilityLabel="Open payment screenshot"
                hitSlop={6}
                onPress={() =>
                  router.push({
                    pathname: "/attachments",
                    params: { photo: JSON.stringify(shot) },
                  })
                }
              >
                <Image
                  source={imageSource(shot)}
                  style={{ width: 36, height: 36, borderRadius: 6 }}
                  contentFit="cover"
                />
              </Pressable>
            ) : null
          }
          onPress={() =>
            router.push({
              pathname: "/payment",
              params: { personId: String(id), key: a.key },
            })
          }
        />
      );
    }
    if (a.kind === "theirSplit") {
      const s = a.theirSplit;
      return (
        <ListRow
          key={a.key}
          first={i === 0}
          symbol="person.2.fill"
          title={s.description}
          subtitle={[
            s.dispute === "open" ? "Disputed" : null,
            s.agreement === "awaiting" ? "Not agreed yet" : null,
            formatDay(a.date),
            formatAmount(s.total),
            "added by them",
          ]
            .filter(Boolean)
            .join(" · ")}
          value={value}
        />
      );
    }
    const s = a.split;
    return (
      <ListRow
        key={a.key}
        first={i === 0}
        symbol="receipt.fill"
        title={s.description}
        subtitle={[
          s.disputes.length ? "Disputed" : null,
          s.awaiting?.length ? "Not agreed yet" : null,
          formatDay(a.date),
          formatAmount(s.total),
          s.paidBy ? `${s.paidBy.name} paid` : "You paid",
        ]
          .filter(Boolean)
          .join(" · ")}
        value={value}
        zoomHref={`/bill?id=${s.id}`}
      />
    );
  };

  return (
    <>
      <Stack.Screen options={{ title: IOS ? "" : (person?.name ?? "") }} />
      {/* The native pull-down menu, no action sheet. */}
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Button
          icon={tb_share}
          accessibilityLabel="Share balance"
          onPress={() => {
            haptic("tap");
            router.push(`/share-card?person=${id}`);
          }}
        />
        <Stack.Toolbar.Menu icon={tb_ellipsis} accessibilityLabel="More">
          {/* `hidden`, not left out: the native menu keeps its items. */}
          <Stack.Toolbar.MenuAction
            icon="bell"
            hidden={net < 1 || !person}
            onPress={() => {
              if (person) void sendReminder(person, net, me.data?.name ?? "");
            }}
          >
            Remind
          </Stack.Toolbar.MenuAction>
          <Stack.Toolbar.MenuAction
            icon="link"
            onPress={() => router.push(`/person/link?personId=${id}`)}
          >
            Share with a link
          </Stack.Toolbar.MenuAction>
          <Stack.Toolbar.MenuAction
            icon="pencil"
            onPress={() => router.push(`/person/new?id=${id}`)}
          >
            Edit
          </Stack.Toolbar.MenuAction>
          <Stack.Toolbar.MenuAction
            icon="trash"
            destructive
            onPress={confirmRemove}
          >
            Remove
          </Stack.Toolbar.MenuAction>
        </Stack.Toolbar.Menu>
      </Stack.Toolbar>
      <ScrollView
        {...page.scroll}
        style={{ backgroundColor: c.background }}
        contentContainerStyle={[ui.screen, page.padTop]}
        refreshControl={
          <PullRefresh
            onRefresh={() =>
              void Promise.all([
                q.refetch(),
                links.refetch(),
                claims.refetch(),
                qc.invalidateQueries({ queryKey: ["settlements"] }),
                qc.invalidateQueries({ queryKey: ["splits", "shared"] }),
              ])
            }
          />
        }
      >
        <SplitHero
          lead={
            <PersonAvatar personId={id} name={person?.name ?? "?"} size={60} />
          }
          leadMorph={personMorph(id, "avatar")}
          title={person?.name ?? ""}
          titleMorph={personMorph(id, "name")}
          meta={person?.username ? `@${person.username}` : "Not on SpentOwl"}
          amountLabel={settled ? "Balance" : net > 0 ? "Owes you" : "You owe"}
          amount={settled ? "Settled up" : formatAmount(Math.abs(net))}
          amountMorph={personMorph(id, "balance")}
          amountColor={settled ? undefined : net > 0 ? c.income : c.expense}
        >
          <ActionButton
            stacked
            label="Add bill"
            symbol="plus.circle.fill"
            color={c.primary}
            onPress={() => router.push(`/bill?personId=${id}`)}
          />
          <ActionButton
            stacked
            label="Settle up"
            symbol="checkmark.circle.fill"
            color={c.primary}
            onPress={() => router.push(`/settle?personId=${id}`)}
          />
          {key ? (
            <ActionButton
              stacked
              label="Chat"
              symbol="bubble.left.and.bubble.right.fill"
              color={c.primary}
              onPress={() => router.push(`/chat/${key}`)}
            />
          ) : null}
        </SplitHero>

        {pending.length ? (
          <>
            <SectionLabel>WAITING TO SYNC</SectionLabel>
            <RowCard>
              {pending.map((o, i) => (
                <ListRow
                  key={o.opId}
                  first={i === 0}
                  symbol="clock.fill"
                  title={o.label}
                  subtitle={
                    o.status === "failed" ? o.error : "Saved on this phone"
                  }
                />
              ))}
            </RowCard>
          </>
        ) : null}

        {person?.linkedUserId ? (
          <NeedsYou userId={person.linkedUserId} />
        ) : null}
        <ClaimList kind="person" claims={claims.data ?? []} />

        <SectionLabel>ACTIVITY</SectionLabel>
        {q.data?.activity.length ? (
          <RowCard>{q.data.activity.map(row)}</RowCard>
        ) : (
          <Empty>
            {q.isPending
              ? "Loading…"
              : (q.error?.message ?? "No bills or payments yet.")}
          </Empty>
        )}

        <LinkList
          links={(links.data ?? []).filter((l) => l.personId === id)}
          urlOf={personLinkUrl}
          newHref={`/person/link?personId=${id}`}
          editHref={(lid) => `/person/link?personId=${id}&id=${lid}`}
          onDelete={delLink}
          due={net > 0 ? net : null}
          intro={
            links.isPending
              ? "Loading…"
              : "Send a read-only page of every bill and payment between you, with your UPI QR for what they owe. No account needed to open it."
          }
        />

        {person?.linkedUserId ? (
          <SplitModePicker
            personId={id}
            name={person.name.split(" ")[0] ?? person.name}
            mode={person.splitMode}
          />
        ) : null}
      </ScrollView>
    </>
  );
}
