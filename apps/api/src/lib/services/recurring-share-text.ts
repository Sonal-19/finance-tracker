import type { SelectRecurringRule } from "$/db/schema";

import { categoryNameQuery, userQuery } from "./recurring-share-queries";
import { deliver } from "./reminder-delivery";

export const FREQ_TEXT = {
  daily: "every day",
  weekly: "every week",
  monthly: "every month",
  yearly: "every year",
} as const;

export const dateText = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });

export type Owner = { id: number; name: string; username?: string | null };

export const ownerLabel = (o: Owner) =>
  o.username ? `${o.name} (@${o.username})` : o.name;

export const someone = async (userId: number) => {
  const [u] = await userQuery.execute({ id: userId });
  return u ? ownerLabel(u) : "Someone";
};

export async function ruleTitle(
  rule: Pick<SelectRecurringRule, "note" | "categoryId">,
) {
  if (rule.note?.trim()) return rule.note.trim();
  const [c] = await categoryNameQuery.execute({ id: rule.categoryId });
  return c?.name ?? "Recurring entry";
}

export function ownerEditLines(
  before: SelectRecurringRule,
  after: SelectRecurringRule,
) {
  const lines: string[] = [];
  if (after.frequency !== before.frequency)
    lines.push(
      `Repeats ${FREQ_TEXT[before.frequency]} → ${FREQ_TEXT[after.frequency]}`,
    );
  if (after.startDate !== before.startDate)
    lines.push(`Restarts from ${dateText(after.startDate)}`);
  if (after.endDate !== before.endDate)
    lines.push(
      after.endDate
        ? `Ends on ${dateText(after.endDate)}`
        : "No end date any more",
    );
  if ((after.note ?? "") !== (before.note ?? ""))
    lines.push(after.note ? `Renamed to "${after.note}"` : "Label removed");
  if (after.status !== before.status && after.status !== "completed")
    lines.push(
      after.status === "paused"
        ? "Paused: nothing is added until it's resumed"
        : "Resumed",
    );
  return lines;
}

export const notify = (
  userId: number,
  shareId: number,
  event: string,
  title: string,
  body: string,
) =>
  deliver({
    userId,
    kind: "shared",
    url: "/recurring",
    dedupeKey: `rshare:${shareId}:${event}:${Date.now()}:${Math.random().toString(36).slice(2, 7)}`,
    title,
    body,
  }).catch((err) => console.error("[RecurringShare] notify failed", err));
