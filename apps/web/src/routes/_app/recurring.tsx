import { createFileRoute } from "@tanstack/react-router";
import {
  Bell,
  BellOff,
  Pause,
  Pencil,
  Play,
  Plus,
  Repeat,
  Share2,
  Trash2,
} from "lucide-react";
import { useState } from "react";

import { ActionRow, type RowAction } from "@/components/common/action-row";
import { CategoryIcon } from "@/components/common/category-icon";
import { confirm } from "@/components/common/confirm-dialog";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState, PageLoader } from "@/components/common/states";
import { FREQ_LABEL } from "@/components/recurring/recurring-labels";
import {
  SharedInvites,
  ShareLine,
} from "@/components/recurring/recurring-share";
import { RecurringSheet } from "@/components/recurring/recurring-sheet";
import { ShareRuleSheet } from "@/components/recurring/share-rule-sheet";
import { Button } from "@/components/ui/button";
import { useAccounts } from "@/hooks/use-accounts";
import {
  type RecurringRule,
  useDeleteRecurring,
  useRecurring,
  useSaveRecurring,
} from "@/hooks/use-recurring";
import { formatAmount, shortDate } from "@/lib/format";
import { describeReminder } from "@/lib/reminders";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_app/recurring")({
  component: RecurringPage,
});

function RecurringPage() {
  const { data, isLoading } = useRecurring();
  const { data: accounts } = useAccounts();
  const accountName = (id: number) =>
    accounts?.accounts.find((a) => a.id === id)?.name;
  const save = useSaveRecurring();
  const del = useDeleteRecurring();
  const [editing, setEditing] = useState<RecurringRule | "new" | null>(null);
  const [sharing, setSharing] = useState<RecurringRule | null>(null);

  const toggle = (r: RecurringRule) =>
    save.mutate({
      id: r.id,
      status: r.status === "active" ? "paused" : "active",
    });
  const remove = async (r: RecurringRule) => {
    if (
      await confirm(
        r.sharedFrom
          ? {
              title: "Leave this shared entry?",
              description: `It stops repeating for you and ${r.sharedFrom.ownerName} is told. Transactions already added stay in your history.`,
              confirmText: "Leave",
              destructive: true,
            }
          : {
              title: "Delete this rule?",
              description: r.shares.some((s) => s.status !== "declined")
                ? "Transactions already added stay in your history. People you shared it with have their copy paused and are notified."
                : "Transactions already added stay in your history.",
              confirmText: "Delete",
              destructive: true,
            },
      )
    )
      del.mutate(r.id);
  };
  const actionsFor = (r: RecurringRule): RowAction[] => [
    {
      label: r.status === "active" ? "Pause" : "Resume",
      icon: r.status === "active" ? Pause : Play,
      swipe: true,
      onSelect: () => toggle(r),
    },
    {
      label: "Edit",
      icon: Pencil,
      tone: "primary",
      onSelect: () => setEditing(r),
    },
    ...(!r.sharedFrom && r.status !== "completed"
      ? [
          {
            label: "Share",
            icon: Share2,
            onSelect: () => setSharing(r),
          } satisfies RowAction,
        ]
      : []),
    {
      label: r.sharedFrom ? "Leave" : "Delete",
      icon: Trash2,
      tone: "destructive",
      swipe: true,
      onSelect: () => void remove(r),
    },
  ];

  const monthlyOut = (data ?? [])
    .filter((r) => r.status === "active" && r.type === "debit")
    .reduce(
      (a, r) =>
        a +
        r.amount *
          { daily: 30, weekly: 4.33, monthly: 1, yearly: 1 / 12 }[r.frequency],
      0,
    );

  return (
    <div className="space-y-5">
      <PageHeader
        title="Recurring"
        description="Rent, salary, EMIs and subscriptions are added automatically. Share one with tagged friends so it repeats for them too."
        actions={
          <Button onClick={() => setEditing("new")}>
            <Plus /> New rule
          </Button>
        }
      />
      {monthlyOut > 0 && (
        <div className="rounded-2xl border bg-card p-4 text-sm">
          Fixed monthly outgo:{" "}
          <b className="tabular text-expense">
            ≈ {formatAmount(Math.round(monthlyOut))}
          </b>
        </div>
      )}
      <SharedInvites />
      {isLoading ? (
        <PageLoader />
      ) : !data?.length ? (
        <EmptyState
          icon={<Repeat className="size-8" />}
          title="No recurring entries"
        >
          Add your rent, salary or subscriptions once and forget about them.
        </EmptyState>
      ) : (
        <div className="divide-y overflow-hidden rounded-2xl border bg-card">
          {data.map((r) => (
            <ActionRow
              key={r.id}
              title={r.note || r.category.name}
              description={`${r.type === "credit" ? "+" : "−"}${formatAmount(r.amount)} · ${FREQ_LABEL[r.frequency]}`}
              actions={actionsFor(r)}
            >
              <div
                role="button"
                tabIndex={0}
                onClick={() => setEditing(r)}
                onKeyDown={(e) => {
                  if (e.target === e.currentTarget && e.key === "Enter")
                    setEditing(r);
                }}
                className={cn(
                  "flex cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 bg-card p-4",
                  r.status !== "active" && "opacity-60",
                )}
              >
                <CategoryIcon icon={r.category.icon} color={r.category.color} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">
                    {r.note || r.category.name}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {FREQ_LABEL[r.frequency]} ·{" "}
                    {accountName(r.accountId) &&
                      `${accountName(r.accountId)} · `}
                    {r.status === "active"
                      ? `next ${shortDate(r.nextRunDate)}`
                      : r.status === "completed"
                        ? "ended"
                        : "paused"}
                    {r.endDate ? ` · until ${shortDate(r.endDate)}` : ""}
                  </p>
                  {r.status === "active" && (
                    <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-muted-foreground">
                      {r.reminder === "off" ? (
                        <BellOff className="size-3 shrink-0" />
                      ) : (
                        <Bell className="size-3 shrink-0" />
                      )}
                      {describeReminder(r)}
                    </p>
                  )}
                  <ShareLine rule={r} />
                </div>
                <span
                  className={cn(
                    "tabular shrink-0 font-semibold",
                    r.type === "credit" && "text-income",
                  )}
                >
                  {r.type === "credit" ? "+" : "−"}
                  {formatAmount(r.amount)}
                </span>
                <div
                  className="swipe-inline -mr-2 ml-auto flex shrink-0 basis-full justify-end sm:basis-auto"
                  onClick={(e) => e.stopPropagation()}
                  onKeyDown={(e) => e.stopPropagation()}
                >
                  {!r.sharedFrom && r.status !== "completed" && (
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label="Share"
                      title="Share with friends"
                      onClick={() => setSharing(r)}
                    >
                      <Share2 />
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={r.status === "active" ? "Pause" : "Resume"}
                    onClick={() => toggle(r)}
                  >
                    {r.status === "active" ? <Pause /> : <Play />}
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Edit"
                    onClick={() => setEditing(r)}
                  >
                    <Pencil />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Delete"
                    onClick={() => void remove(r)}
                  >
                    <Trash2 />
                  </Button>
                </div>
              </div>
            </ActionRow>
          ))}
        </div>
      )}
      <RecurringSheet value={editing} onClose={() => setEditing(null)} />
      <ShareRuleSheet rule={sharing} onClose={() => setSharing(null)} />
    </div>
  );
}
