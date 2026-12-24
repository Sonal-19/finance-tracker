import { isLiquidGlassAvailable } from "expo-glass-effect";
import { router, Stack } from "expo-router";
import { Pressable, ScrollView, Text, View } from "react-native";

import { AddFab } from "@/components/add-fab";
import { MeAvatar, MeToolbar } from "@/components/avatar";
import { ComingUpCard } from "@/components/coming-up";
import { EmptyAction } from "@/components/empty-action";
import { EventCard } from "@/components/event-card";
import { GuestBanner } from "@/components/home/guest-banner";
import { SpendingHero } from "@/components/home/spending-hero";
import { styles } from "@/components/home/spending-hero.styles";
import { useHome } from "@/components/home/use-home";
import { ActionButton } from "@/components/native/action-button";
import { NativeButton } from "@/components/native/button";
import { PullRefresh } from "@/components/pull-refresh";
import { SyncBanner } from "@/components/sync-banner";
import { TopCategories } from "@/components/top-categories";
import { TxnList } from "@/components/txns/txn-list";
import { ZoomLink } from "@/components/zoom-link";
import { haptic } from "@/lib/haptics";
import { ANDROID, IOS } from "@/lib/platform";
import { pressedStyle } from "@/lib/press";

const ME_GONE = 44;

const UNDER_BAR = IOS && isLiquidGlassAvailable();

export default function HomeScreen() {
  const state = useHome();
  const {
    c,
    me,
    summary,
    recent,
    guest,
    tap,
    unread,
    bookMenu,
    tb_bell,
    scanButton,
    stopScene,
    barHeight,
    meGone,
    setMeGone,
    refresh,
    firstName,
    latest,
  } = state;

  return (
    <>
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

        <GuestBanner {...state} />

        <ComingUpCard />

        <EventCard />

        <SpendingHero {...state} />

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
          <View
            style={[
              styles.card,
              { backgroundColor: c.card, borderColor: c.border },
            ]}
          >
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
          <>
            <TxnList groups={[{ key: "recent", txns: latest }]} inset={0} />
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
