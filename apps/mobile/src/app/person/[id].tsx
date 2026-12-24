import { router, Stack } from "expo-router";
import { ScrollView } from "react-native";

import { ClaimList } from "@/components/claim-list";
import { LinkList } from "@/components/link-list";
import { personMorph } from "@/components/morph";
import { ActionButton } from "@/components/native/action-button";
import { PersonAvatar } from "@/components/person-avatar";
import { PullRefresh } from "@/components/pull-refresh";
import { NeedsYou } from "@/components/split/needs-you";
import { SplitHero } from "@/components/split/split-hero";
import { SplitModePicker } from "@/components/split/split-mode";
import { usePersonScreen } from "@/components/split/use-person-screen";
import { Empty, ListRow, RowCard, SectionLabel, ui } from "@/components/ui";
import { formatAmount } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { personLinkUrl } from "@/lib/links";
import { IOS } from "@/lib/platform";
import { sendReminder } from "@/lib/split";

export default function PersonScreen() {
  const {
    page,
    c,
    tb_ellipsis,
    tb_share,
    id,
    q,
    me,
    qc,
    links,
    claims,
    delLink,
    pending,
    person,
    net,
    settled,
    key,
    confirmRemove,
    row,
  } = usePersonScreen();

  return (
    <>
      <Stack.Screen options={{ title: IOS ? "" : (person?.name ?? "") }} />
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
