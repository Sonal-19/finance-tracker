import { router, Stack } from "expo-router";
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { EmptyAction } from "@/components/empty-action";
import { pageMorph } from "@/components/morph";
import { PageTitle, usePageScroll } from "@/components/page-title";
import { PullRefresh } from "@/components/pull-refresh";
import {
  Empty,
  EntityIcon,
  ListRow,
  Meter,
  RowCard,
  SectionLabel,
  ui,
} from "@/components/ui";
import { formatAmount } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { useDeleteBudget } from "@/lib/manage";
import { ANDROID } from "@/lib/platform";
import { useRipple } from "@/lib/press";
import { useBudget } from "@/lib/queries";
import { useColors } from "@/lib/theme";

function Line(props: {
  icon?: { icon: string | null; color: string | null };
  title: string;
  spent: number;
  budget: number;
  first?: boolean;
  onPress: () => void;
  onLongPress?: () => void;
}) {
  const c = useColors();
  const ripple = useRipple();
  const left = props.budget - props.spent;
  const state =
    left < 0 ? `${formatAmount(-left)} over` : `${formatAmount(left)} left`;
  const sums = `${formatAmount(props.spent)} of ${formatAmount(props.budget)}`;
  if (ANDROID)
    return (
      <ListRow
        lead={props.icon}
        symbol="chart.pie.fill"
        title={props.title}
        subtitle={sums}
        value={{
          text: state,
          color: left < 0 ? c.expense : c.muted,
          quiet: true,
        }}
        meter={{ value: props.spent, max: props.budget }}
        onPress={props.onPress}
        onLongPress={props.onLongPress}
      />
    );
  return (
    <Pressable
      android_ripple={ripple}
      onPress={props.onPress}
      onLongPress={props.onLongPress}
      style={({ pressed }) => [
        styles.line,
        !props.first && {
          borderTopWidth: StyleSheet.hairlineWidth,
          borderTopColor: c.border,
        },
        pressed && !ripple && { backgroundColor: c.border },
      ]}
    >
      <View style={styles.top}>
        {props.icon ? <EntityIcon {...props.icon} size={28} /> : null}
        <Text
          style={{ flex: 1, color: c.foreground, fontSize: 16 }}
          numberOfLines={1}
        >
          {props.title}
        </Text>
        <Text
          style={{
            color: left < 0 ? c.expense : c.muted,
            fontSize: 14,
            fontVariant: ["tabular-nums"],
          }}
        >
          {state}
        </Text>
      </View>
      <Meter value={props.spent} max={props.budget} />
      <Text
        style={{ color: c.muted, fontSize: 12, fontVariant: ["tabular-nums"] }}
      >
        {sums}
      </Text>
    </Pressable>
  );
}

/** This month's budgets: one overall, and per expense category. */
export default function BudgetsScreen() {
  const page = usePageScroll();
  const c = useColors();
  const q = useBudget();
  const remove = useDeleteBudget();
  const d = q.data;

  return (
    <>
      <Stack.Screen
        options={{
          headerRight: () => (
            <Text
              onPress={() => router.push("/budgets/edit")}
              style={{ color: c.primary, fontSize: 17, fontWeight: "600" }}
              accessibilityRole="button"
            >
              Add
            </Text>
          ),
        }}
      />
      <ScrollView
        {...page.scroll}
        style={{ backgroundColor: c.background }}
        contentContainerStyle={[ui.screen, page.padTop]}
        refreshControl={<PullRefresh onRefresh={() => void q.refetch()} />}
      >
        <PageTitle title={"Budgets"} morph={pageMorph("budgets")} />
        {!d ? <Empty>{q.error?.message ?? "Loading…"}</Empty> : null}
        {d ? (
          <>
            <SectionLabel>THIS MONTH</SectionLabel>
            <RowCard>
              {d.overall.budget !== null ? (
                <Line
                  first
                  title="Everything"
                  spent={d.overall.spent}
                  budget={d.overall.budget}
                  onPress={() => router.push("/budgets/edit?overall=1")}
                />
              ) : (
                <ListRow
                  first
                  symbol="plus.circle.fill"
                  title="Set a monthly budget"
                  subtitle={`Spent so far: ${formatAmount(d.overall.spent)}`}
                  onPress={() => router.push("/budgets/edit?overall=1")}
                />
              )}
            </RowCard>
            <SectionLabel>BY CATEGORY</SectionLabel>
            {d.categories.length ? (
              <RowCard>
                {d.categories.map((b, i) => (
                  <Line
                    key={b.id}
                    first={i === 0}
                    icon={b.category}
                    title={b.category.name}
                    spent={b.spent}
                    budget={b.amount}
                    onPress={() =>
                      router.push(`/budgets/edit?categoryId=${b.category.id}`)
                    }
                    onLongPress={() => {
                      haptic("warning");
                      Alert.alert(
                        `Remove the ${b.category.name} budget?`,
                        undefined,
                        [
                          { text: "Cancel", style: "cancel" },
                          {
                            text: "Remove",
                            style: "destructive",
                            onPress: () => remove.mutate(b.id),
                          },
                        ],
                      );
                    }}
                  />
                ))}
              </RowCard>
            ) : (
              <>
                <Empty>No category budgets yet.</Empty>
                <EmptyAction label="Set a budget" href="/budgets/edit" />
              </>
            )}
          </>
        ) : null}
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  line: { paddingHorizontal: 16, paddingVertical: 12, gap: 8 },
  top: { flexDirection: "row", alignItems: "center", gap: 10 },
});
