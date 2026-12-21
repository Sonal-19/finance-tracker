import { useNavigate } from "@tanstack/react-router";
import { format } from "date-fns";
import {
  BellOff,
  BellRing,
  Pause,
  Pencil,
  Play,
  Repeat,
  Trash2,
} from "lucide-react";

import { SectionCard } from "@/components/app/section-card";
import { ActionRow, type RowAction } from "@/components/common/action-row";
import { confirm } from "@/components/common/confirm-dialog";
import { EmptyState, PageLoader } from "@/components/common/states";
import { timeLabel } from "@/components/common/time-input";
import { REPEAT_LABEL } from "@/components/reminders/reminder-labels";
import { Button } from "@/components/ui/button";
import {
  type Reminder,
  useDeleteReminder,
  useReminders,
  useUpcomingReminders,
  useUpdateReminder,
} from "@/hooks/use-reminders";
import { formatAmount, formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

/* ---------------- my reminders ---------------- */

export function MyReminders({ onEdit }: { onEdit: (r: Reminder) => void }) {
  const { data, isLoading } = useReminders();
  const update = useUpdateReminder();
  const del = useDeleteReminder();
  if (isLoading && !data) return <PageLoader />;
  if (!data?.length)
    return (
      <EmptyState
        icon={<BellRing className="size-8" />}
        title="No reminders yet"
      >
        Pay the credit card bill, renew insurance, collect money from a friend:
        set a reminder and get a notification on time.
      </EmptyState>
    );
  const toggle = (r: Reminder) =>
    update.mutate({
      id: r.id,
      status: r.status === "active" ? "paused" : "active",
    });
  const remove = async (r: Reminder) => {
    if (
      await confirm({
        title: "Delete this reminder?",
        confirmText: "Delete",
        destructive: true,
      })
    )
      del.mutate(r.id);
  };
  const actionsFor = (r: Reminder): RowAction[] => [
    ...(r.status !== "done"
      ? [
          {
            label: r.status === "active" ? "Pause" : "Resume",
            icon: r.status === "active" ? Pause : Play,
            swipe: true,
            onSelect: () => toggle(r),
          } satisfies RowAction,
        ]
      : []),
    { label: "Edit", icon: Pencil, tone: "primary", onSelect: () => onEdit(r) },
    {
      label: "Delete",
      icon: Trash2,
      tone: "destructive",
      swipe: true,
      onSelect: () => void remove(r),
    },
  ];
  return (
    <div className="divide-y overflow-hidden rounded-2xl border bg-card">
      {data.map((r) => (
        <ActionRow key={r.id} title={r.title} actions={actionsFor(r)}>
          <div
            role="button"
            tabIndex={0}
            onClick={() => onEdit(r)}
            onKeyDown={(e) => {
              if (e.target === e.currentTarget && e.key === "Enter") onEdit(r);
            }}
            className={cn(
              "flex cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 bg-card p-4",
              r.status !== "active" && "opacity-60",
            )}
          >
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent text-accent-foreground">
              {r.status === "paused" ? (
                <BellOff className="size-5" />
              ) : (
                <BellRing className="size-5" />
              )}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{r.title}</p>
              <p className="truncate text-xs text-muted-foreground">
                {REPEAT_LABEL[r.repeat]} · {timeLabel(r.time)} ·{" "}
                {r.status === "active"
                  ? `next ${format(new Date(r.nextAt), "EEE, d MMM, h:mm a")}`
                  : r.status === "paused"
                    ? "paused"
                    : "done"}
              </p>
              {r.note && (
                <p className="truncate text-xs text-muted-foreground">
                  {r.note}
                </p>
              )}
            </div>
            <div
              className="swipe-inline -mr-2 ml-auto flex shrink-0"
              onClick={(e) => e.stopPropagation()}
              onKeyDown={(e) => e.stopPropagation()}
            >
              {r.status !== "done" && (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={r.status === "active" ? "Pause" : "Resume"}
                  onClick={() => toggle(r)}
                >
                  {r.status === "active" ? <Pause /> : <Play />}
                </Button>
              )}
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Edit"
                onClick={() => onEdit(r)}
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
  );
}

export function Upcoming() {
  const { data, isLoading } = useUpcomingReminders();
  const navigate = useNavigate();
  return (
    <SectionCard
      title="Coming up from recurring entries"
      action={
        <Button
          variant="ghost"
          size="sm"
          onClick={() => navigate({ to: "/recurring" })}
        >
          <Repeat /> Recurring
        </Button>
      }
    >
      <p className="-mt-2 mb-3 text-sm text-muted-foreground">
        By default you're reminded 3, 2 and 1 days before each entry posts, once
        a day at 9:00 AM. Change it per entry under Recurring.
      </p>
      {isLoading && !data ? (
        <PageLoader />
      ) : !data?.length ? (
        <p className="text-sm text-muted-foreground">
          Nothing in the next month.
        </p>
      ) : (
        <ul className="divide-y">
          {data.map((u) => (
            <li key={u.recurringId} className="py-3 first:pt-0 last:pb-0">
              <div className="flex items-center justify-between gap-3">
                <p className="min-w-0 truncate font-medium">{u.title}</p>
                <span
                  className={cn(
                    "tabular shrink-0 text-sm font-semibold",
                    u.type === "credit" && "text-income",
                  )}
                >
                  {u.type === "credit" ? "+" : "−"}
                  {formatAmount(u.amount)}
                </span>
              </div>
              <p className="text-xs text-muted-foreground">
                Posts {formatDate(u.runDate)} · reminders{" "}
                {u.slots
                  .map((s) => format(new Date(s.at), "d MMM, h:mm a"))
                  .join(" · ")}
              </p>
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  );
}
