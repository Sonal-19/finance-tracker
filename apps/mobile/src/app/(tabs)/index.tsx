import { useQueryClient } from "@tanstack/react-query";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { askForAccount, openScan } from "@/components/account-needed";
import { AddFab } from "@/components/add-fab";
import { BookSwitcher } from "@/components/book-switcher";
import { ComingUpCard } from "@/components/coming-up";
import { EmptyAction } from "@/components/empty-action";
import { EventCard } from "@/components/event-card";
import { NativeSwitch } from "@/components/native/switch";
import { PullRefresh } from "@/components/pull-refresh";
import { type SFSymbol, SymbolView } from "@/components/symbol";
import { SyncBanner } from "@/components/sync-banner";
import { TransactionRow } from "@/components/transaction-row";
import { useBookScope } from "@/lib/book-scope";
import { formatAmount, formatAmountShort } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { useInbox } from "@/lib/notifications";
import { PHONE } from "@/lib/platform";
import { usePrefs } from "@/lib/prefs";
import {
  useBudget,
  useMe,
  useMonthSummary,
  useTodaySummary,
  useTotalBalance,
  useTransactions,
} from "@/lib/queries";
import { canScan } from "@/lib/receipt";
import { useIsGuest } from "@/lib/session";
import { liveActivitiesAvailable } from "@/lib/shared";
import { useColors } from "@/lib/theme";

/** The inbox, with a count of unread ones. */
function Bell() {
  const c = useColors();
  const unread = useInbox().data?.unread ?? 0;
  return (
    <Pressable
      hitSlop={10}
      onPress={() => {
        haptic("tap");
        router.push("/notifications");
      }}
      accessibilityRole="button"
      accessibilityLabel={
        unread ? `Notifications, ${unread} unread` : "Notifications"
      }
      style={({ pressed }) => [
        styles.scanBtn,
        { backgroundColor: c.card, opacity: pressed ? 0.7 : 1 },
      ]}
    >
      <SymbolView
        name={unread ? "bell.badge.fill" : "bell"}
        size={19}
        tintColor={c.primary}
      />
      {unread ? (
        <View style={[styles.badge, { backgroundColor: c.expense }]}>
          <Text style={[styles.badgeText, { color: c.onDestructive }]}>
            {unread > 99 ? "99+" : unread}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}

function QuickButton(props: {
  label: string;
  symbol: SFSymbol;
  color: string;
  onPress: () => void;
}) {
  const c = useColors();
  return (
    <Pressable
      onPress={() => {
        haptic("medium");
        props.onPress();
      }}
      style={({ pressed }) => [
        styles.quick,
        { backgroundColor: c.card, transform: [{ scale: pressed ? 0.96 : 1 }] },
      ]}
    >
      <SymbolView name={props.symbol} size={22} tintColor={props.color} />
      <Text style={[styles.quickText, { color: c.foreground }]}>
        {props.label}
      </Text>
    </Pressable>
  );
}

export default function HomeScreen() {
  const c = useColors();
  const qc = useQueryClient();
  const me = useMe();
  const { bookId } = useBookScope();
  const summary = useMonthSummary(bookId);
  const today = useTodaySummary(bookId);
  const balance = useTotalBalance();
  const budget = useBudget(bookId);
  const recent = useTransactions(bookId);
  const guest = useIsGuest();
  const liveActivity = usePrefs((s) => s.liveActivity);
  const setPrefs = usePrefs((s) => s.set);
  const refresh = async () => {
    haptic("light");
    await qc.invalidateQueries();
  };

  const current = summary.data?.current;
  const firstName = me.data?.name.split(" ")[0];
  const latest = recent.data?.pages[0]?.items.slice(0, 8) ?? [];
  const overall = budget.data?.overall;
  const progress =
    overall?.budget && current
      ? Math.min(1, current.expense / overall.budget)
      : null;

  return (
    <View style={styles.flex}>
      <SafeAreaView
        edges={["top"]}
        style={[styles.flex, { backgroundColor: c.background }]}
      >
        <ScrollView
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={styles.content}
          refreshControl={<PullRefresh onRefresh={refresh} />}
        >
          <View style={styles.greetingRow}>
            <Text style={[styles.greeting, { color: c.foreground }]}>
              {firstName ? `Hi, ${firstName}` : "Home"}
            </Text>
            <View style={styles.headerButtons}>
              <BookSwitcher />
              {guest ? null : <Bell />}
              {canScan() ? (
                <Pressable
                  hitSlop={10}
                  onPress={() => {
                    haptic("tap");
                    openScan();
                  }}
                  accessibilityRole="button"
                  accessibilityLabel="Scan a receipt"
                  style={({ pressed }) => [
                    styles.scanBtn,
                    { backgroundColor: c.card, opacity: pressed ? 0.7 : 1 },
                  ]}
                >
                  <SymbolView
                    name="doc.text.viewfinder"
                    size={20}
                    tintColor={c.primary}
                  />
                </Pressable>
              ) : null}
            </View>
          </View>

          {guest ? (
            <Pressable
              onPress={() =>
                askForAccount("Back up your books and sync every device.")
              }
              style={({ pressed }) => [
                styles.nudge,
                { backgroundColor: c.card, opacity: pressed ? 0.7 : 1 },
              ]}
            >
              <SymbolView name="iphone" size={20} tintColor={c.primary} />
              <View style={styles.flex}>
                <Text style={[styles.nudgeTitle, { color: c.foreground }]}>
                  Saved on this {PHONE} only
                </Text>
                <Text style={[styles.nudgeText, { color: c.muted }]}>
                  Create a free account to back up and sync
                </Text>
              </View>
              <SymbolView name="chevron.right" size={14} tintColor={c.muted} />
            </Pressable>
          ) : null}

          <ComingUpCard />

          <EventCard />

          <Pressable
            onLongPress={() => {
              haptic("heavy");
              router.push("/transactions");
            }}
          >
            <LinearGradient
              colors={[c.hero, c.heroEnd]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.hero}
            >
              <Text style={styles.heroLabel}>Spent this month</Text>
              <Text style={styles.heroAmount}>
                {current ? formatAmount(current.expense) : "—"}
              </Text>
              {progress !== null && overall?.budget ? (
                <View style={styles.budget}>
                  <View style={styles.track}>
                    <View
                      style={[
                        styles.fill,
                        {
                          width: `${Math.max(3, progress * 100)}%`,
                          backgroundColor: progress >= 1 ? "#fdba74" : "#fff",
                        },
                      ]}
                    />
                  </View>
                  <Text style={styles.heroLabel}>
                    {current && current.expense <= overall.budget
                      ? `${formatAmountShort(overall.budget - current.expense)} left of ${formatAmountShort(overall.budget)}`
                      : `${formatAmountShort((current?.expense ?? 0) - overall.budget)} over budget`}
                  </Text>
                </View>
              ) : null}
              <View style={styles.heroRow}>
                <View>
                  <Text style={styles.heroLabel}>Today</Text>
                  <Text style={styles.heroValue}>
                    {today.data
                      ? formatAmount(today.data.current.expense)
                      : "—"}
                  </Text>
                </View>
                <View>
                  <Text style={styles.heroLabel}>Income</Text>
                  <Text style={styles.heroValue}>
                    {current ? formatAmount(current.income) : "—"}
                  </Text>
                </View>
                <View style={styles.alignEnd}>
                  <Text style={styles.heroLabel}>Balance</Text>
                  <Text style={styles.heroValue}>
                    {balance.data
                      ? formatAmountShort(balance.data.balance)
                      : "—"}
                  </Text>
                </View>
              </View>
            </LinearGradient>
          </Pressable>

          <View style={styles.quickRow}>
            <QuickButton
              label="Expense"
              symbol="arrow.up.right.circle.fill"
              color={c.expense}
              onPress={() =>
                router.push({ pathname: "/add", params: { type: "debit" } })
              }
            />
            <QuickButton
              label="Income"
              symbol="arrow.down.left.circle.fill"
              color={c.income}
              onPress={() =>
                router.push({ pathname: "/add", params: { type: "credit" } })
              }
            />
          </View>

          {liveActivitiesAvailable() ? (
            <View style={[styles.live, { backgroundColor: c.card }]}>
              <SymbolView
                name="bolt.badge.clock.fill"
                size={24}
                tintColor={c.primary}
              />
              <View style={styles.flex}>
                <Text style={[styles.liveTitle, { color: c.foreground }]}>
                  Today on Lock Screen
                </Text>
                <Text style={[styles.liveSub, { color: c.muted }]}>
                  Live Activity with today's spending and the Dynamic Island
                </Text>
              </View>
              <NativeSwitch
                value={liveActivity}
                onChange={(v) => {
                  haptic(v ? "success" : "light");
                  setPrefs({ liveActivity: v });
                }}
              />
            </View>
          ) : null}

          <SyncBanner />

          <View style={styles.sectionRow}>
            <Text style={[styles.section, { color: c.muted }]}>RECENT</Text>
            <Pressable onPress={() => router.push("/transactions")}>
              <Text style={[styles.seeAll, { color: c.primary }]}>See all</Text>
            </Pressable>
          </View>
          <View style={[styles.card, { borderColor: c.border }]}>
            {latest.length === 0 ? (
              <>
                <Text style={[styles.empty, { color: c.muted }]}>
                  {recent.isPending ? "Loading…" : "No transactions yet"}
                </Text>
                {recent.isPending ? null : (
                  <EmptyAction
                    label="Add your first expense"
                    href="/add?type=debit"
                  />
                )}
              </>
            ) : (
              latest.map((t) => <TransactionRow key={t.id} txn={t} />)
            )}
          </View>
          <Text style={[styles.hint, { color: c.muted }]}>
            Swipe a row for Edit / Delete, press and hold for a preview.
          </Text>
        </ScrollView>
      </SafeAreaView>
      <AddFab />
    </View>
  );
}

const styles = StyleSheet.create({
  headerButtons: { flexDirection: "row", gap: 10 },
  badge: {
    position: "absolute",
    top: -4,
    right: -4,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeText: { fontSize: 11, fontWeight: "700" },
  greetingRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  scanBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  nudge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
    borderRadius: 16,
  },
  nudgeTitle: { fontSize: 15, fontWeight: "600" },
  nudgeText: { fontSize: 13, marginTop: 2 },
  flex: { flex: 1 },
  content: { padding: 16, gap: 16, paddingBottom: 160 },
  greeting: { fontSize: 34, fontWeight: "700" },
  hero: { borderRadius: 24, padding: 20, gap: 8 },
  heroLabel: { color: "rgba(255,255,255,0.8)", fontSize: 14 },
  heroAmount: {
    color: "#fff",
    fontSize: 38,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  budget: { gap: 6 },
  track: {
    height: 6,
    borderRadius: 3,
    backgroundColor: "rgba(255,255,255,0.25)",
    overflow: "hidden",
  },
  fill: { height: 6, borderRadius: 3 },
  heroRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 8,
  },
  heroValue: {
    color: "#fff",
    fontSize: 17,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  alignEnd: { alignItems: "flex-end" },
  quickRow: { flexDirection: "row", gap: 12 },
  quick: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: 16,
    paddingVertical: 14,
  },
  quickText: { fontSize: 16, fontWeight: "600" },
  live: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 16,
    padding: 14,
  },
  liveTitle: { fontSize: 16, fontWeight: "600" },
  liveSub: { fontSize: 13 },
  sectionRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 8,
    marginHorizontal: 4,
  },
  section: { fontSize: 13, fontWeight: "600" },
  seeAll: { fontSize: 15, fontWeight: "500" },
  card: {
    borderRadius: 20,
    overflow: "hidden",
    borderWidth: StyleSheet.hairlineWidth,
  },
  empty: { padding: 20, textAlign: "center" },
  hint: { fontSize: 12, textAlign: "center" },
});
