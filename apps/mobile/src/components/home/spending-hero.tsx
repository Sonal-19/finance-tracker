import { router } from "expo-router";
import { Pressable, Text, View } from "react-native";

import { Link } from "@/components/menu-link";
import { shareMonth } from "@/components/month/share-month";
import { SymbolView } from "@/components/symbol";
import { formatAmount, formatAmountShort, HIDDEN_AMOUNT } from "@/lib/format";
import { gradient } from "@/lib/gradient";
import { haptic } from "@/lib/haptics";
import { todayYmd } from "@/lib/local";
import { monthLong, step } from "@/lib/periods";
import { usePrefs } from "@/lib/prefs";
import { pressedStyle, rippleClip, useRipple, useTapGuard } from "@/lib/press";

import { styles } from "./spending-hero.styles";
import type { HomeState } from "./use-home";

type HeroProps = Pick<
  HomeState,
  "c" | "current" | "progress" | "overall" | "today" | "balance" | "summary"
>;

const EARLIER_MONTHS = [-1, -2, -3, -4, -5];

export function SpendingHero(props: HeroProps) {
  const ripple = useRipple({ color: "rgba(255,255,255,0.24)" });
  const tap = useTapGuard();
  const hidden = usePrefs((s) => s.hideAmounts);
  const now = todayYmd();
  const summary = props.summary.data;
  // The wrapper keeps the native menu from counting as a second item in the page's gap.
  return (
    <View>
      <Link href="/month" asChild>
        <Link.Trigger>
          <Link.AppleZoom>
            <Pressable
              android_ripple={ripple}
              onPressIn={(e) => {
                tap.onPressIn(e);
                haptic("select");
              }}
              onPress={(e) => {
                if (tap.moved(e)) e.preventDefault();
              }}
              accessibilityRole="button"
              accessibilityHint="Opens the month's breakdown"
              style={({ pressed }) => [
                styles.heroPress,
                rippleClip,
                pressedStyle(pressed, 0.85),
              ]}
            >
              <HeroBody {...props} hidden={hidden} />
            </Pressable>
          </Link.AppleZoom>
        </Link.Trigger>
        <Link.Menu>
          <Link.MenuAction
            title="Add expense"
            icon="plus"
            onPress={() =>
              router.push({ pathname: "/add", params: { type: "debit" } })
            }
          />
          <Link.MenuAction
            title={hidden ? "Show amounts" : "Hide amounts"}
            icon={hidden ? "eye" : "eye.slash"}
            onPress={() => usePrefs.getState().set({ hideAmounts: !hidden })}
          />
          <Link.MenuAction
            title="Share summary"
            icon="square.and.arrow.up"
            disabled={!summary}
            onPress={() => summary && shareMonth(summary, true)}
          />
          <Link.Menu title="Another month" icon="calendar">
            {EARLIER_MONTHS.map((n) => {
              const date = step("month", now, n);
              return (
                <Link.MenuAction
                  key={date}
                  title={`${monthLong(date)} ${date.slice(0, 4)}`}
                  onPress={() =>
                    router.push(`/month?month=${date.slice(0, 7)}`)
                  }
                />
              );
            })}
          </Link.Menu>
        </Link.Menu>
      </Link>
    </View>
  );
}

function HeroBody({
  c,
  current,
  progress,
  overall,
  today,
  balance,
  hidden,
}: HeroProps & { hidden: boolean }) {
  const show = (text: string | undefined) =>
    hidden ? HIDDEN_AMOUNT : (text ?? "—");
  return (
    <View style={[styles.hero, gradient([c.hero, c.heroEnd])]}>
      <View style={styles.heroTop}>
        <Text style={styles.heroLabel}>Spent this month</Text>
        <SymbolView
          name="chevron.right"
          size={14}
          tintColor="rgba(255,255,255,0.8)"
        />
      </View>
      <Text style={styles.heroAmount}>
        {show(current && formatAmount(current.expense))}
      </Text>
      {progress !== null && overall?.budget && !hidden ? (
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
            {show(today.data && formatAmount(today.data.current.expense))}
          </Text>
        </View>
        <View>
          <Text style={styles.heroLabel}>Income</Text>
          <Text style={styles.heroValue}>
            {show(current && formatAmount(current.income))}
          </Text>
        </View>
        <View style={styles.alignEnd}>
          <Text style={styles.heroLabel}>Balance</Text>
          <Text style={styles.heroValue}>
            {show(balance.data && formatAmountShort(balance.data.balance))}
          </Text>
        </View>
      </View>
    </View>
  );
}
