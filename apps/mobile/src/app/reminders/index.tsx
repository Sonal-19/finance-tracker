import { router, Stack } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { AccountNeeded } from "@/components/account-needed";
import { EmptyAction } from "@/components/empty-action";
import { Footnote } from "@/components/form-rows";
import { Link } from "@/components/menu-link";
import { pageMorph } from "@/components/morph";
import { PageTitle, usePageScroll } from "@/components/page-title";
import { PullRefresh } from "@/components/pull-refresh";
import { SymbolView } from "@/components/symbol";
import { Card, Empty, MenuRow, SectionLabel, ui } from "@/components/ui";
import { formatDay, formatSignedAmount } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { useRipple } from "@/lib/press";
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
  const c = useColors();
  const ripple = useRipple();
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
    <Link href={`/reminders/edit?id=${r.id}`} asChild>
      <Link.Trigger>
        <Pressable android_ripple={ripple} onPressIn={() => haptic("select")}>
          {({ pressed }) => (
            <View
              style={[
                styles.row,
                !first && {
                  borderTopWidth: StyleSheet.hairlineWidth,
                  borderTopColor: c.border,
                },
                pressed && !ripple && { backgroundColor: c.border },
                off && { opacity: 0.55 },
              ]}
            >
              <SymbolView
                name={
                  r.status === "done"
                    ? "checkmark.circle.fill"
                    : r.repeat === "once"
                      ? "bell.fill"
                      : "bell.and.waves.left.and.right.fill"
                }
                size={22}
                tintColor={off ? c.muted : c.primary}
              />
              <View style={styles.text}>
                <Text
                  style={{ color: c.foreground, fontSize: 16 }}
                  numberOfLines={1}
                >
                  {r.title}
                </Text>
                <Text
                  style={{ color: c.muted, fontSize: 13 }}
                  numberOfLines={2}
                >
                  {sub}
                </Text>
              </View>
            </View>
          )}
        </Pressable>
      </Link.Trigger>
      <Link.Menu>
        {r.status === "done" ? null : (
          <Link.MenuAction
            title={r.status === "paused" ? "Resume" : "Pause"}
            icon={r.status === "paused" ? "play" : "pause"}
            onPress={() =>
              status.mutate({
                id: r.id,
                status: r.status === "paused" ? "active" : "paused",
              })
            }
          />
        )}
        <Link.MenuAction
          title="Delete"
          icon="trash"
          destructive
          onPress={() => remove(r.id)}
        />
      </Link.Menu>
    </Link>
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
  const ripple = useRipple();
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
          <Card>
            {active.map((r, i) => (
              <ReminderRow key={r.id} r={r} first={i === 0} />
            ))}
          </Card>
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
            <Card>
              {recurring.map((u, i) => {
                const next = u.slots[0]
                  ? new Date(String(u.slots[0].at))
                  : null;
                return (
                  <Link
                    key={u.recurringId}
                    href={`/recurring/edit?id=${u.recurringId}`}
                    asChild
                  >
                    <Pressable android_ripple={ripple}>
                      {({ pressed }) => (
                        <View
                          style={[
                            styles.row,
                            i > 0 && {
                              borderTopWidth: StyleSheet.hairlineWidth,
                              borderTopColor: c.border,
                            },
                            pressed && !ripple && { backgroundColor: c.border },
                          ]}
                        >
                          <SymbolView
                            name="arrow.triangle.2.circlepath"
                            size={20}
                            tintColor={c.primary}
                          />
                          <View style={styles.text}>
                            <Text
                              style={{ color: c.foreground, fontSize: 16 }}
                              numberOfLines={1}
                            >
                              {u.title}
                            </Text>
                            <Text style={{ color: c.muted, fontSize: 13 }}>
                              {[
                                `${u.type === "credit" ? "Expected" : "Due"} ${formatDay(u.runDate)}`,
                                next ? `reminder ${whenLabel(next)}` : null,
                              ]
                                .filter(Boolean)
                                .join(" · ")}
                            </Text>
                          </View>
                          <Text
                            style={{
                              color: u.type === "credit" ? c.income : c.expense,
                              fontSize: 15,
                              fontWeight: "600",
                              fontVariant: ["tabular-nums"],
                            }}
                          >
                            {formatSignedAmount(u.amount, u.type)}
                          </Text>
                        </View>
                      )}
                    </Pressable>
                  </Link>
                );
              })}
            </Card>
            <Footnote>
              Set each one's reminder on the recurring entry itself.
            </Footnote>
          </>
        ) : null}

        {rest.length ? (
          <>
            <SectionLabel>PAUSED & DONE</SectionLabel>
            <Card>
              {rest.map((r, i) => (
                <ReminderRow key={r.id} r={r} first={i === 0} />
              ))}
            </Card>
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

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingHorizontal: 16,
    paddingVertical: 12,
    minHeight: 56,
  },
  text: { flex: 1, gap: 2 },
  add: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 16,
    padding: 16,
  },
});
