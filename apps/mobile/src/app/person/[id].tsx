import { Image } from "expo-image";
import { router, Stack, useLocalSearchParams } from "expo-router";
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { ClaimList, LinkList } from "@/components/link-list";
import { Morph, personMorph } from "@/components/morph";
import { PageTitle, usePageScroll } from "@/components/page-title";
import { PullRefresh } from "@/components/pull-refresh";
import {
  Avatar,
  Card,
  Empty,
  ListRow,
  SectionLabel,
  ui,
} from "@/components/ui";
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
import { rippleClip, useRipple } from "@/lib/press";
import { useMe } from "@/lib/queries";
import {
  type Activity,
  balanceText,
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
  const ripple = useRipple();
  const tb_ellipsis = useToolbarIcon("ellipsis");
  const tb_share = useToolbarIcon("square.and.arrow.up");
  const id = Number(useLocalSearchParams<{ id: string }>().id);
  const q = usePerson(id);
  // The list's balance already counts payments still waiting to sync.
  const listed = usePeople().data?.find((p) => p.id === id);
  const me = useMe();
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
    const amount = (
      <Text
        style={{
          fontSize: 15,
          fontWeight: "600",
          fontVariant: ["tabular-nums"],
          color:
            Math.abs(effect) < 1 ? c.muted : effect > 0 ? c.income : c.expense,
        }}
      >
        {Math.abs(effect) < 1
          ? "—"
          : `${effect > 0 ? "+" : "−"}${formatAmount(Math.abs(effect))}`}
      </Text>
    );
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
            formatDay(a.date),
            s.recordedBy === "them" ? "Recorded by them" : null,
            s.note,
          ]
            .filter(Boolean)
            .join(" · ")}
          right={
            shot ? (
              <View
                style={{ flexDirection: "row", alignItems: "center", gap: 10 }}
              >
                {amount}
                {/* Its own target: the row opens the payment, this the photo. */}
                <Pressable
                  android_ripple={ripple}
                  accessibilityRole="imagebutton"
                  accessibilityLabel="Open payment screenshot"
                  hitSlop={6}
                  style={[rippleClip, { borderRadius: 6 }]}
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
              </View>
            ) : (
              amount
            )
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
          subtitle={`${formatDay(a.date)} · ${formatAmount(s.total)} · added by them`}
          right={amount}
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
        subtitle={`${formatDay(a.date)} · ${formatAmount(s.total)} · ${s.paidBy ? `${s.paidBy.name} paid` : "You paid"}`}
        right={amount}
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
              void Promise.all([q.refetch(), links.refetch(), claims.refetch()])
            }
          />
        }
      >
        <PageTitle title={person?.name ?? ""} morph={personMorph(id, "name")} />
        <View style={styles.hero}>
          <Morph id={personMorph(id, "avatar")}>
            <Avatar
              name={person?.name ?? "?"}
              linked={!!person?.linkedUserId}
              size={64}
            />
          </Morph>
          {person?.username ? (
            <Text style={{ color: c.muted, fontSize: 15 }}>
              @{person.username}
            </Text>
          ) : null}
          <Morph id={personMorph(id, "balance")}>
            <Text
              style={{
                fontSize: 28,
                fontWeight: "700",
                color:
                  Math.abs(net) < 1
                    ? c.foreground
                    : net > 0
                      ? c.income
                      : c.expense,
              }}
            >
              {balanceText(net)}
            </Text>
          </Morph>
        </View>

        {/* Actions as grouped rows, like the transaction screen. */}
        <Card>
          <ListRow
            first
            symbol="plus.circle.fill"
            title="Add bill"
            onPress={() => router.push(`/bill?personId=${id}`)}
          />
          <ListRow
            symbol="checkmark.circle.fill"
            title="Settle up"
            onPress={() => router.push(`/settle?personId=${id}`)}
          />
          {net >= 1 && person ? (
            <ListRow
              symbol="bell.fill"
              title="Remind"
              subtitle={`Ask for ${formatAmount(net)}`}
              onPress={() =>
                void sendReminder(person, net, me.data?.name ?? "")
              }
            />
          ) : null}
          {key ? (
            <ListRow
              symbol="bubble.left.and.bubble.right.fill"
              title="Chat"
              onPress={() => router.push(`/chat/${key}`)}
            />
          ) : null}
        </Card>

        {pending.length ? (
          <>
            <SectionLabel>WAITING TO SYNC</SectionLabel>
            <Card>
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
            </Card>
          </>
        ) : null}

        <ClaimList kind="person" claims={claims.data ?? []} />

        <SectionLabel>ACTIVITY</SectionLabel>
        {q.data?.activity.length ? (
          <Card>{q.data.activity.map(row)}</Card>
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
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: "center", gap: 6, paddingVertical: 8 },
});
