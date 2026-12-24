import { useQueryClient } from "@tanstack/react-query";
import { isLiquidGlassAvailable } from "expo-glass-effect";
import { router, Stack } from "expo-router";
import { useHeaderHeight } from "expo-router/react-navigation";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { askForAccount } from "@/components/account-needed";
import { AddFab } from "@/components/add-fab";
import { MeAvatar, MeToolbar } from "@/components/avatar";
import { useBookMenu } from "@/components/book-switcher";
import { ComingUpCard } from "@/components/coming-up";
import { EmptyAction } from "@/components/empty-action";
import { EventCard } from "@/components/event-card";
import { ActionButton } from "@/components/native/action-button";
import { NativeButton } from "@/components/native/button";
import { PullRefresh } from "@/components/pull-refresh";
import { useScanButton } from "@/components/scan-button";
import { SymbolView } from "@/components/symbol";
import { SyncBanner } from "@/components/sync-banner";
import { TopCategories } from "@/components/top-categories";
import { TxnList } from "@/components/txns/txn-list";
import { ZoomLink } from "@/components/zoom-link";
import { useBookScope } from "@/lib/book-scope";
import { formatAmount, formatAmountShort } from "@/lib/format";
import { gradient } from "@/lib/gradient";
import { haptic } from "@/lib/haptics";
import { useInbox } from "@/lib/notifications";
import { ANDROID, IOS, PHONE } from "@/lib/platform";
import { pressedStyle, rippleClip, useRipple, useTapGuard } from "@/lib/press";
import {
  useBudget,
  useMe,
  useMonthSummary,
  useTodaySummary,
  useTotalBalance,
  useTransactions,
} from "@/lib/queries";
import { useSeasonScene } from "@/lib/season-scene";
import { useIsGuest } from "@/lib/session";
import { useColors } from "@/lib/theme";
import { useToolbarIcon } from "@/lib/toolbar-icons";

/** How far the page scrolls before its avatar row is under the nav bar. */
const ME_GONE = 44;
/** The list scrolls under a transparent bar (`TabStack`), so its offset
 * starts a bar's height above zero. */
const UNDER_BAR = IOS && isLiquidGlassAvailable();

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
  const tap = useTapGuard();
  const unread = useInbox().data?.unread ?? 0;
  const bookMenu = useBookMenu();
  const tb_bell = useToolbarIcon(unread ? "bell.badge" : "bell");
  const scanButton = useScanButton();
  const stopScene = useSeasonScene();
  const ripple = useRipple();
  // The avatar row scrolled away: the nav bar shows the avatar instead.
  const barHeight = useHeaderHeight();
  const [meGone, setMeGone] = useState(false);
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
    <>
      {/* The page draws its own title (avatar + name, top left), which
          opens Settings with the zoom: a nav-bar item has no zoom source. */}
      <Stack.Screen options={{ title: "", headerLargeTitle: false }} />
      <MeToolbar shown={meGone} />
      <Stack.Toolbar placement="right">
        {bookMenu}
        {guest ? null : (
          <Stack.Toolbar.Button
            icon={tb_bell}
            tintColor={c.primary}
            accessibilityLabel={
              unread ? `Notifications, ${unread} unread` : "Notifications"
            }
            onPress={() => {
              haptic("tap");
              router.push("/notifications");
            }}
          >
            {unread ? (
              <Stack.Toolbar.Badge
                style={{ backgroundColor: c.expense, color: c.onDestructive }}
              >
                {unread > 99 ? "99+" : String(unread)}
              </Stack.Toolbar.Badge>
            ) : null}
          </Stack.Toolbar.Button>
        )}
        {scanButton}
      </Stack.Toolbar>
      {/* The ScrollView is the screen's first view: the nav bar tracks it
          (large title collapse, scroll-edge glass). */}
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: c.background }}
        contentContainerStyle={styles.content}
        refreshControl={<PullRefresh onRefresh={refresh} />}
        scrollEventThrottle={32}
        onScroll={(e) => {
          const y = e.nativeEvent.contentOffset.y;
          setMeGone(y + (UNDER_BAR ? barHeight : 0) > ME_GONE);
        }}
        // Android draws the festival scene on the UI thread: it makes way
        // for a scroll rather than share frames with it.
        onScrollBeginDrag={ANDROID ? stopScene : undefined}
      >
        <ZoomLink href="/settings">
          <Pressable
            onPressIn={tap.onPressIn}
            onPress={(e) => {
              if (tap.moved(e)) e.preventDefault();
              else haptic("tap");
            }}
            accessibilityRole="button"
            accessibilityLabel={`${me.data?.name || "You"}. Settings`}
          >
            {({ pressed }) => (
              <View style={[styles.me, pressedStyle(pressed, 0.7)]}>
                <MeAvatar size={44} morph />
                <Text
                  style={[styles.meName, { color: c.foreground }]}
                  numberOfLines={1}
                >
                  {firstName || "Home"}
                </Text>
              </View>
            )}
          </Pressable>
        </ZoomLink>

        {guest ? (
          <Pressable
            android_ripple={ripple}
            onPress={() =>
              askForAccount("Back up your books and sync every device.")
            }
            style={({ pressed }) => [
              styles.nudge,
              { backgroundColor: c.card },
              rippleClip,
              pressedStyle(pressed, 0.7),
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
          <View style={[styles.hero, gradient([c.hero, c.heroEnd])]}>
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
                  {today.data ? formatAmount(today.data.current.expense) : "—"}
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
                  {balance.data ? formatAmountShort(balance.data.balance) : "—"}
                </Text>
              </View>
            </View>
          </View>
        </Pressable>

        <View style={styles.quickRow}>
          <ActionButton
            label="Expense"
            symbol="arrow.up.right"
            color={c.expense}
            onPress={() =>
              router.push({ pathname: "/add", params: { type: "debit" } })
            }
          />
          <ActionButton
            label="Income"
            symbol="arrow.down.left"
            color={c.income}
            onPress={() =>
              router.push({ pathname: "/add", params: { type: "credit" } })
            }
          />
        </View>

        <TopCategories categories={summary.data?.expenseByCategory} />

        <SyncBanner />

        <View style={styles.sectionRow}>
          <Text style={[styles.section, { color: c.muted }]}>RECENT</Text>
          <NativeButton
            variant="plain"
            size="small"
            label="See all"
            onPress={() => router.push("/transactions")}
          />
        </View>
        {latest.length === 0 ? (
          <View style={[styles.card, { borderColor: c.border }]}>
            <Text style={[styles.empty, { color: c.muted }]}>
              {recent.isPending ? "Loading…" : "No transactions yet"}
            </Text>
            {recent.isPending ? null : (
              <EmptyAction
                label="Add your first expense"
                href="/add?type=debit"
              />
            )}
          </View>
        ) : (
          // The screen already pads 16 either side.
          <>
            <TxnList groups={[{ key: "recent", txns: latest }]} inset={0} />
            {/* Where the recent list ends, the way on to all of them. */}
            <NativeButton
              variant="glass"
              size="regular"
              symbol="list.bullet"
              label="More transactions"
              onPress={() => router.push("/transactions")}
              style={styles.more}
            />
          </>
        )}
        <Text style={[styles.hint, { color: c.muted }]}>
          Swipe a row for Edit / Delete, press and hold for a preview.
        </Text>
      </ScrollView>
      <AddFab />
    </>
  );
}

const styles = StyleSheet.create({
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
  me: { flexDirection: "row", alignItems: "center", gap: 12 },
  meName: { flex: 1, fontSize: 30, fontWeight: "700" },
  more: { alignSelf: "center" },
  content: { padding: 16, gap: 16, paddingBottom: 160 },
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
  sectionRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 8,
    marginHorizontal: 4,
  },
  section: { fontSize: 13, fontWeight: "600" },
  card: {
    borderRadius: 20,
    overflow: "hidden",
    borderWidth: StyleSheet.hairlineWidth,
  },
  empty: { padding: 20, textAlign: "center" },
  hint: { fontSize: 12, textAlign: "center" },
});
