import { router, Stack } from "expo-router";
import { ScrollView, Text } from "react-native";

import { pageMorph } from "@/components/morph";
import { PageTitle, usePageScroll } from "@/components/page-title";
import { PullRefresh } from "@/components/pull-refresh";
import { Empty, ListRow, RowCard, SectionLabel, ui } from "@/components/ui";
import { type EventItem, useEvents } from "@/lib/events";
import { formatAmount, formatDay } from "@/lib/format";
import { ANDROID } from "@/lib/platform";
import { useColors } from "@/lib/theme";

function when(e: EventItem) {
  if (e.startDate && e.endDate)
    return `${formatDay(e.startDate)} – ${formatDay(e.endDate)}`;
  if (e.startDate) return `From ${formatDay(e.startDate)}`;
  return null;
}

/** Settings → Events: every event, the running one first. */
export default function EventsScreen() {
  const page = usePageScroll();
  const c = useColors();
  const q = useEvents();
  const all = q.data ?? [];
  const running = all.filter((e) => e.activeSince);
  const rest = all.filter((e) => !e.activeSince);

  const row = (e: EventItem, i: number) => (
    <ListRow
      key={e.id}
      first={i === 0}
      lead={{ icon: e.icon, color: e.color, size: ANDROID ? 40 : 32 }}
      title={e.name}
      subtitle={[
        when(e),
        `${formatAmount(e.spent)} spent${e.budget ? ` of ${formatAmount(e.budget)}` : ""}`,
      ]
        .filter(Boolean)
        .join(" · ")}
      href
      onPress={() => router.push(`/events/edit?id=${e.id}`)}
    />
  );

  return (
    <>
      <Stack.Screen
        options={{
          headerRight: () => (
            <Text
              onPress={() => router.push("/events/edit")}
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
        <PageTitle title={"Events"} morph={pageMorph("events")} />
        {!q.data ? <Empty>{q.error?.message ?? "Loading…"}</Empty> : null}
        {q.data && !all.length ? (
          <Empty>
            Planning a trip, a wedding or a festival? Add it as an event and
            everything you spend while it runs is grouped together.
          </Empty>
        ) : null}
        {running.length ? (
          <>
            <SectionLabel>HAPPENING NOW</SectionLabel>
            <RowCard>{running.map(row)}</RowCard>
          </>
        ) : null}
        {rest.length ? (
          <>
            <SectionLabel>OTHER EVENTS</SectionLabel>
            <RowCard>{rest.map(row)}</RowCard>
          </>
        ) : null}
      </ScrollView>
    </>
  );
}
