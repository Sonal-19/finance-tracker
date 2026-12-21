import { Check, Inbox, Users, X } from "lucide-react";
import { useState } from "react";

import { CategoryIcon } from "@/components/common/category-icon";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  type RecurringRule,
  type SharedRecurring,
  useAnswerRecurringShare,
  useSharedRecurring,
} from "@/hooks/use-recurring";
import { formatAmount, shortDate } from "@/lib/format";
import { cn } from "@/lib/utils";

import { AcceptShareSheet } from "./accept-share-sheet";
import { FREQ_LABEL, ownerOf, STATUS_LABEL } from "./recurring-labels";

/* ---------------- invitations to me ---------------- */

/** Recurring entries other people shared with me, to accept or decline. */
export function SharedInvites() {
  const { data } = useSharedRecurring();
  const answer = useAnswerRecurringShare();
  const [accepting, setAccepting] = useState<SharedRecurring | null>(null);
  if (!data?.length) return null;
  return (
    <section className="space-y-2">
      <h2 className="flex items-center gap-2 text-sm font-semibold">
        <Inbox className="size-4" /> Shared with you
        <Badge variant="secondary">{data.length}</Badge>
      </h2>
      <div className="divide-y overflow-hidden rounded-2xl border border-primary/30 bg-card">
        {data.map((s) => (
          <div
            key={s.id}
            className="flex flex-wrap items-center gap-x-3 gap-y-2 p-4"
          >
            <CategoryIcon icon={s.category.icon} color={s.category.color} />
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">
                {s.rule.note || s.category.name}
              </p>
              <p className="text-xs text-muted-foreground">
                From {ownerOf(s)} · {FREQ_LABEL[s.rule.frequency]} · next{" "}
                {shortDate(s.rule.nextRunDate)}
                {s.rule.endDate ? ` · until ${shortDate(s.rule.endDate)}` : ""}
                {s.rule.status === "paused" ? " · paused" : ""}
              </p>
              <p className="text-xs text-muted-foreground">
                Your share{" "}
                <b
                  className={cn(
                    "tabular",
                    s.rule.type === "credit" ? "text-income" : "text-expense",
                  )}
                >
                  {s.rule.type === "credit" ? "+" : "−"}
                  {formatAmount(s.amount)}
                </b>{" "}
                of {formatAmount(s.rule.amount)}
              </p>
            </div>
            <div className="ml-auto flex shrink-0 gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={answer.isPending}
                onClick={() => answer.mutate({ id: s.id, accept: false })}
              >
                <X /> Decline
              </Button>
              <Button size="sm" onClick={() => setAccepting(s)}>
                <Check /> Accept
              </Button>
            </div>
          </div>
        ))}
      </div>
      <AcceptShareSheet value={accepting} onClose={() => setAccepting(null)} />
    </section>
  );
}

/* ---------------- sharing my rule ---------------- */

/** One line under a rule: who it's shared with, or who shared it. */
export function ShareLine({ rule }: { rule: RecurringRule }) {
  if (rule.sharedFrom)
    return (
      <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-muted-foreground">
        <Users className="size-3 shrink-0" />
        Shared by {ownerOf(rule.sharedFrom)} · total{" "}
        {formatAmount(rule.sharedFrom.ownerAmount)}
      </p>
    );
  if (!rule.shares.length) return null;
  return (
    <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-muted-foreground">
      <Users className="size-3 shrink-0" />
      {rule.shares
        .map(
          (s) =>
            `${s.name}${s.status === "accepted" ? "" : ` (${STATUS_LABEL[s.status].toLowerCase()})`}`,
        )
        .join(", ")}
    </p>
  );
}
