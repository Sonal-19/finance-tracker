import { router, Stack } from "expo-router";
import { ScrollView } from "react-native";

import { AccountNeeded } from "@/components/account-needed";
import { EmptyAction } from "@/components/empty-action";
import { Footnote } from "@/components/form-rows";
import { pageMorph } from "@/components/morph";
import { PageTitle, usePageScroll } from "@/components/page-title";
import { PullRefresh } from "@/components/pull-refresh";
import {
  Card,
  Empty,
  ListRow,
  MenuRow,
  RowCard,
  SectionLabel,
  ui,
} from "@/components/ui";
import { formatDay, formatSignedAmount } from "@/lib/format";
import {
  COMING_UP_CHOICES,
  comingUpLabel,
  type Reminder,
  REPEATS,
  useComingUpDays,
  useDeleteReminder,
  useReminders,
  useReminderStatus,
  useUpcomingReminders,
  whenLabel,
} from "@/lib/reminders";
import { useIsGuest } from "@/lib/session";
import { useColors } from "@/lib/theme";
import { useToolbarIcon } from "@/lib/toolbar-icons";

function ReminderRow({ r, first }: { r: Reminder; first: boolean }) {
  const status = useReminderStatus();
  const remove = useDeleteReminder();
  const off = r.status !== "active";
  const repeat = REPEATS.find((x) => x.value === r.repeat);
  const sub = [
    r.status === "done"
      ? "Done"
      : r.status === "paused"
        ? "Paused"
        : r.nextAt
          ? whenLabel(new Date(String(r.nextAt)))
          : `${formatDay(r.date)} ${r.time.slice(0, 5)}`,
    r.repeat !== "once" ? repeat?.label : null,
    r.note,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <ListRow
      first={first}
      symbol={
        r.status === "done"
          ? "checkmark.circle.fill"
          : r.repeat === "once"
            ? "bell.fill"
            : "bell.and.waves.left.and.right.fill"
      }
      title={r.title}
      subtitle={sub}
      dim={off}
      pushHref={`/reminders/edit?id=${r.id}`}
      menu={[
        r.status !== "done" && {
          title: r.status === "paused" ? "Resume" : "Pause",
          icon: r.status === "paused" ? "play" : "pause",
          onPress: () =>
            status.mutate({
              id: r.id,
              status: r.status === "paused" ? "active" : "paused",
            }),
        },
        {
          title: "Delete",
          icon: "trash",
          destructive: true,
          onPress: () => remove(r.id),
        },
      ]}
    />
  );
}

/**
 * Reminders: your own (a date and time, once or repeating) and the ones
 * recurring entries send before they're due, plus how early Home's
 * "Coming up" card starts showing them.
 */
function RemindersSigned() {
  const page = usePageScroll();
  const c = useColors();
  const tb_plus = useToolbarIcon("plus");
  const q = useReminders();
  const upcoming = useUpcomingReminders();
  const home = useComingUpDays();
  const mine = q.data ?? [];
  const active = mine.filter((r) => r.status === "active");
  const rest = mine.filter((r) => r.status !== "active");
  const recurring = (upcoming.data ?? []).slice(0, 10);

  return (
    <>
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Button
          icon={tb_plus}
          accessibilityLabel="New reminder"
          onPress={() => router.push("/reminders/edit")}
        />
      </Stack.Toolbar>
      <ScrollView
        {...page.scroll}
        style={{ backgroundColor: c.background }}
        contentContainerStyle={[ui.screen, page.padTop]}
        refreshControl={
          <PullRefresh
            onRefresh={() =>
              void Promise.all([q.refetch(), upcoming.refetch()])
            }
          />
        }
      >
        <PageTitle title={"Reminders"} morph={pageMorph("reminders")} />
        <Card>
          <MenuRow
            label="Show on Home"
            value={String(home.days)}
            options={COMING_UP_CHOICES.map((n) => ({
              value: String(n),
              label: comingUpLabel(n),
            }))}
            onChange={(v) => home.set(Number(v))}
          />
        </Card>
        <Footnote>
          {home.days
            ? `The Coming up card appears ${comingUpLabel(home.days).toLowerCase()} a reminder or a recurring entry, and stays away otherwise. Notifications still go out at their own time.`
            : "No Coming up card on Home. Notifications still go out at their own time."}
        </Footnote>

        <SectionLabel>MY REMINDERS</SectionLabel>
        {active.length ? (
          <RowCard>
            {active.map((r, i) => (
              <ReminderRow key={r.id} r={r} first={i === 0} />
            ))}
          </RowCard>
        ) : q.isPending ? (
          <Empty>Loading…</Empty>
        ) : (
          <>
            <Empty>No reminders yet.</Empty>
            <EmptyAction label="Add a reminder" href="/reminders/edit" />
          </>
        )}

        {recurring.length ? (
          <>
            <SectionLabel>FROM RECURRING</SectionLabel>
            <RowCard>
              {recurring.map((u, i) => {
                const next = u.slots[0]
                  ? new Date(String(u.slots[0].at))
                  : null;
                return (
                  <ListRow
                    key={u.recurringId}
                    first={i === 0}
                    symbol="arrow.triangle.2.circlepath"
                    title={u.title}
                    subtitle={[
                      `${u.type === "credit" ? "Expected" : "Due"} ${formatDay(u.runDate)}`,
                      next ? `reminder ${whenLabel(next)}` : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                    value={{
                      text: formatSignedAmount(u.amount, u.type),
                      color: u.type === "credit" ? c.income : c.expense,
                    }}
                    pushHref={`/recurring/edit?id=${u.recurringId}`}
                  />
                );
              })}
            </RowCard>
            <Footnote>
              Set each one's reminder on the recurring entry itself.
            </Footnote>
          </>
        ) : null}

        {rest.length ? (
          <>
            <SectionLabel>PAUSED & DONE</SectionLabel>
            <RowCard>
              {rest.map((r, i) => (
                <ReminderRow key={r.id} r={r} first={i === 0} />
              ))}
            </RowCard>
          </>
        ) : null}
      </ScrollView>
    </>
  );
}

export default function RemindersScreen() {
  if (useIsGuest())
    return (
      <>
        {/* The card has its own title. */}
        <Stack.Screen options={{ title: "" }} />
        <AccountNeeded
          symbol="bell.badge.fill"
          title="Reminders"
          body="Reminders are sent by the server, so they arrive even when the app is closed. They need a free account."
          points={[
            "Once or repeating, at your time",
            "Before every recurring bill is due",
            "A Coming up card on Home",
          ]}
        />
      </>
    );
  return <RemindersSigned />;
}
