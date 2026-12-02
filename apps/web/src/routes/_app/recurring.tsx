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
import { AccountPicker, BookPicker } from "@/components/app/pickers";
import { ActionRow, type RowAction } from "@/components/common/action-row";
import { CategoryIcon } from "@/components/common/category-icon";
import { confirm } from "@/components/common/confirm-dialog";
import { DateInput } from "@/components/common/date-input";
import { Field } from "@/components/common/field";
import { PageHeader } from "@/components/common/page-header";
import { ResponsiveSheet } from "@/components/common/responsive-sheet";
import { Segmented } from "@/components/common/segmented";
import { EmptyState, PageLoader } from "@/components/common/states";
import { TimeInput } from "@/components/common/time-input";
import {
  CategoryGrid,
  FREQ_LABEL,
  SharedInvites,
  ShareLine,
  ShareRuleSheet,
} from "@/components/recurring/recurring-share";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAccounts, useActiveAccounts } from "@/hooks/use-accounts";
import { useActiveBooks } from "@/hooks/use-books";
import {
  type RecurringInput,
  type RecurringRule,
  useCategories,
  useDeleteRecurring,
  useRecurring,
  useSaveRecurring,
} from "@/hooks/use-finance";
import {
  formatAmount,
  fromAmount,
  shortDate,
  toAmount,
  todayStr,
  ymd,
} from "@/lib/format";
import { describeReminder } from "@/lib/reminders";
import { cn } from "@/lib/utils";
import { MAX_DAYS_BEFORE } from "$/lib/utils/reminders";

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

type Form = Omit<RecurringInput, "amount" | "categoryId"> & {
  amount: string;
  categoryId: number | null;
};

function RecurringSheet({
  value,
  onClose,
}: {
  value: RecurringRule | "new" | null;
  onClose: () => void;
}) {
  const { data: categories = [] } = useCategories();
  const { defaultAccount } = useActiveAccounts();
  const { defaultBook } = useActiveBooks();
  const save = useSaveRecurring();
  const blank: Form = {
    type: "debit",
    amount: "",
    categoryId: null,
    note: "",
    frequency: "monthly",
    startDate: todayStr(),
    endDate: null,
    reminder: "default",
    reminderDaysBefore: 3,
    reminderTime: "09:00",
    reminderCadence: "daily",
  };
  const [form, setForm] = useState<Form>(blank);
  const [last, setLast] = useState(value);
  if (value !== last) {
    setLast(value);
    setForm(
      value && value !== "new"
        ? {
            type: value.type,
            amount: String(fromAmount(value.amount)),
            categoryId: value.categoryId,
            accountId: value.accountId,
            bookId: value.bookId,
            note: value.note ?? "",
            frequency: value.frequency,
            startDate: ymd(value.startDate),
            endDate: value.endDate ? ymd(value.endDate) : null,
            reminder: value.reminder,
            reminderDaysBefore: value.reminderDaysBefore ?? 3,
            reminderTime: value.reminderTime ?? "09:00",
            reminderCadence: value.reminderCadence ?? "daily",
          }
        : blank,
    );
  }
  const cats = categories.filter((c) => c.type === form.type);
  const valid = Number(form.amount) > 0 && form.categoryId !== null;
  /** Someone else's shared rule: they own the amount, schedule and label. */
  const copy = value && value !== "new" ? value.sharedFrom : null;

  return (
    <ResponsiveSheet
      open={!!value}
      onOpenChange={(o) => !o && onClose()}
      title={value === "new" ? "New recurring entry" : "Edit recurring entry"}
      description={
        copy
          ? `Shared by ${copy.ownerName}: they set the amount, schedule and label, and you're notified when they change. You choose where it's filed and the reminder.`
          : "Past dates from the start date are filled in automatically."
      }
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!valid || form.categoryId === null) return;
          if (copy && value && value !== "new") {
            save.mutate(
              {
                id: value.id,
                categoryId: form.categoryId,
                accountId: form.accountId,
                bookId: form.bookId,
                reminder: form.reminder,
                reminderDaysBefore: form.reminderDaysBefore,
                reminderTime: form.reminderTime,
                reminderCadence: form.reminderCadence,
              },
              { onSuccess: onClose },
            );
            return;
          }
          save.mutate(
            {
              id: value && value !== "new" ? value.id : undefined,
              ...form,
              amount: toAmount(Number(form.amount)),
              categoryId: form.categoryId,
              note: form.note?.trim() || null,
              endDate: form.endDate || null,
            },
            { onSuccess: onClose },
          );
        }}
      >
        <fieldset disabled={!!copy} className="space-y-4 disabled:opacity-60">
          <Segmented
            className="w-full"
            value={form.type}
            onChange={(type) => setForm({ ...form, type, categoryId: null })}
            options={[
              { value: "debit", label: "Expense" },
              { value: "credit", label: "Income" },
            ]}
          />
          <div className="grid grid-cols-2 gap-3">
            <Field label="Amount (₹)" htmlFor="rec-amount">
              <Input
                id="rec-amount"
                inputMode="decimal"
                value={form.amount}
                onChange={(e) =>
                  setForm({
                    ...form,
                    amount: e.target.value.replace(/[^\d.]/g, ""),
                  })
                }
                placeholder="18000"
              />
            </Field>
            <Field label="Repeats" htmlFor="rec-freq">
              <select
                id="rec-freq"
                className="h-11 w-full rounded-md border border-input bg-transparent px-3 md:h-9"
                value={form.frequency}
                onChange={(e) =>
                  setForm({
                    ...form,
                    frequency: e.target.value as Form["frequency"],
                  })
                }
              >
                {Object.entries(FREQ_LABEL).map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            </Field>
          </div>
        </fieldset>
        <div className="space-y-2">
          <Label>Category</Label>
          <CategoryGrid
            categories={cats}
            value={form.categoryId}
            onChange={(categoryId) => setForm({ ...form, categoryId })}
          />
        </div>
        <fieldset disabled={!!copy} className="space-y-4 disabled:opacity-60">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Start date" htmlFor="rec-start">
              <DateInput
                id="rec-start"
                value={form.startDate}
                onChange={(v) => setForm({ ...form, startDate: v })}
              />
            </Field>
            <Field label="End date (optional)" htmlFor="rec-end">
              <DateInput
                id="rec-end"
                min={form.startDate}
                value={form.endDate ?? ""}
                onChange={(v) => setForm({ ...form, endDate: v || null })}
              />
            </Field>
          </div>
        </fieldset>
        <AccountPicker
          label={form.type === "credit" ? "Received in" : "Paid via"}
          value={form.accountId ?? defaultAccount?.id ?? null}
          onChange={(id) => setForm({ ...form, accountId: id })}
        />
        <BookPicker
          value={form.bookId ?? defaultBook?.id ?? null}
          onChange={(id) => setForm({ ...form, bookId: id })}
        />
        <ReminderFields form={form} setForm={setForm} />
        <Field
          label="Label"
          htmlFor="rec-note"
          className={cn(copy && "opacity-60")}
        >
          <Input
            id="rec-note"
            value={form.note ?? ""}
            maxLength={500}
            onChange={(e) => setForm({ ...form, note: e.target.value })}
            disabled={!!copy}
            placeholder="e.g. Flat rent, Netflix"
          />
        </Field>
        <Button
          type="submit"
          size="lg"
          className="w-full"
          disabled={!valid || save.isPending}
        >
          Save
        </Button>
      </form>
    </ResponsiveSheet>
  );
}

/** When to be reminded before the entry posts. */
function ReminderFields({
  form,
  setForm,
}: {
  form: Form;
  setForm: (f: Form) => void;
}) {
  const mode = form.reminder ?? "default";
  const days = form.reminderDaysBefore ?? 3;
  return (
    <div className="space-y-3 rounded-xl border p-3">
      <div className="flex items-center justify-between gap-2">
        <Label className="flex items-center gap-1.5">
          <Bell className="size-4" /> Reminder
        </Label>
        <span className="text-xs text-muted-foreground">
          {describeReminder({ ...form, reminder: mode })}
        </span>
      </div>
      <Segmented
        className="w-full"
        size="sm"
        value={mode}
        onChange={(reminder) => setForm({ ...form, reminder })}
        options={[
          { value: "default", label: "3 days before" },
          { value: "custom", label: "Custom" },
          { value: "off", label: "Off" },
        ]}
      />
      {mode === "custom" && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Days before" htmlFor="rec-rem-days">
              <Input
                id="rec-rem-days"
                inputMode="numeric"
                value={String(days)}
                onChange={(e) => {
                  const n = Number(e.target.value.replace(/\D/g, "") || 0);
                  setForm({
                    ...form,
                    reminderDaysBefore: Math.min(MAX_DAYS_BEFORE, n),
                  });
                }}
              />
            </Field>
            <Field label="At" htmlFor="rec-rem-time">
              <TimeInput
                id="rec-rem-time"
                value={form.reminderTime ?? "09:00"}
                onChange={(reminderTime) => setForm({ ...form, reminderTime })}
              />
            </Field>
          </div>
          {days > 0 && (
            <Segmented
              className="w-full"
              size="sm"
              value={form.reminderCadence ?? "daily"}
              onChange={(reminderCadence) =>
                setForm({ ...form, reminderCadence })
              }
              options={[
                { value: "daily", label: "Every day until due" },
                { value: "once", label: "Just once" },
              ]}
            />
          )}
        </div>
      )}
    </div>
  );
}
