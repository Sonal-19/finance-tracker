import { router } from "expo-router";

import { ListRow, RowCard } from "@/components/ui";

import type { RecurringEditState } from "./use-recurring-edit";

export function RecurringRuleActions({
  rule,
  ended,
  paused,
  status,
  id,
  copy,
}: Pick<
  RecurringEditState,
  "rule" | "ended" | "paused" | "status" | "id" | "copy"
>) {
  return (
    <>
      {rule && !ended ? (
        <RowCard>
          <ListRow
            first
            symbol={paused ? "play.circle.fill" : "pause.circle.fill"}
            title={paused ? "Resume" : "Pause"}
            onPress={() =>
              status.mutate(
                { id, status: paused ? "active" : "paused" },
                { onSuccess: () => router.back() },
              )
            }
          />
          {copy ? null : (
            <ListRow
              symbol="person.2.fill"
              title="Share"
              subtitle={
                rule.shares.length
                  ? `Shared with ${rule.shares.length} ${rule.shares.length === 1 ? "person" : "people"}`
                  : null
              }
              href
              onPress={() => router.push(`/recurring/share?id=${id}`)}
            />
          )}
        </RowCard>
      ) : null}
    </>
  );
}
