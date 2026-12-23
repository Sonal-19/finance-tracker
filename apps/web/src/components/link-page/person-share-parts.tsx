import { ChevronDown, HandCoins, Receipt } from "lucide-react";
import { useState } from "react";

import { CategoryIcon } from "@/components/common/category-icon";
import type { PublicPersonShare } from "@/hooks/use-person-shares";
import { dayLabel, formatAmount } from "@/lib/format";
import { SPLIT_METHODS } from "@/lib/split";
import { cn } from "@/lib/utils";

// The parts of a person link's page (`/p/$token`).

export type Activity = PublicPersonShare["activity"][number];

export function Tile({
  label,
  value,
  income,
}: {
  label: string;
  value: number;
  income?: boolean;
}) {
  return (
    <div className="rounded-xl bg-muted/60 p-2.5">
      <p className="truncate text-xs text-muted-foreground">{label}</p>
      <p className={cn("tabular font-semibold", income && "text-income")}>
        {formatAmount(value)}
      </p>
    </div>
  );
}

export function Chip({
  on,
  onClick,
  children,
}: {
  on: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-sm whitespace-nowrap",
        on
          ? "border-primary bg-primary text-primary-foreground"
          : "bg-card hover:bg-muted",
      )}
    >
      {children}
    </button>
  );
}

export function byMonth(items: Activity[]) {
  const months: { month: string; yourShare: number; items: Activity[] }[] = [];
  for (const a of items) {
    const month = a.date.slice(0, 7);
    let m = months[months.length - 1];
    if (m?.month !== month) {
      m = { month, yourShare: 0, items: [] };
      months.push(m);
    }
    m.items.push(a);
    if (a.kind === "split") m.yourShare += a.yourShare;
  }
  return months;
}

/** "you owe ₹X" / "owes you ₹X" / "settled" for a running balance. */
function balanceText(n: number, owner: string) {
  if (Math.abs(n) < 1) return "settled";
  return n > 0
    ? `you owe ${formatAmount(n)}`
    : `${owner} owes you ${formatAmount(-n)}`;
}

export function BillRow({
  bill,
  owner,
  showRunning,
}: {
  bill: Extract<Activity, { kind: "split" }>;
  owner: string;
  showRunning: boolean;
}) {
  const [open, setOpen] = useState(false);
  const method = SPLIT_METHODS.find((m) => m.value === bill.method)?.label;
  const effect =
    bill.effect > 0
      ? { text: `+${formatAmount(bill.effect)} you owe`, cls: "text-expense" }
      : bill.effect < 0
        ? {
            text: `${formatAmount(-bill.effect)} ${owner} owes you`,
            cls: "text-income",
          }
        : {
            text:
              bill.agreement === "awaiting"
                ? "doesn't count yet: you haven't agreed to it"
                : `not between you and ${owner}`,
            cls: "text-muted-foreground",
          };
  return (
    <li>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-muted/40"
      >
        {bill.category ? (
          <CategoryIcon icon={bill.category.icon} color={bill.category.color} />
        ) : (
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-accent text-accent-foreground">
            <Receipt className="size-5" />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{bill.description}</p>
          <p className="truncate text-xs text-muted-foreground">
            {[
              dayLabel(bill.date),
              `${bill.paidBy.kind === "you" ? "You" : bill.paidBy.name} paid ${formatAmount(bill.total)}`,
              bill.group?.name,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <p className={cn("tabular truncate text-xs", effect.cls)}>
            {effect.text}
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p className="tabular font-semibold">
            {formatAmount(bill.yourShare)}
          </p>
          <p className="text-[11px] text-muted-foreground">your share</p>
        </div>
        <ChevronDown
          className={cn(
            "size-4 shrink-0 text-muted-foreground transition print:hidden",
            open && "rotate-180",
          )}
        />
      </button>
      {open && (
        <div className="space-y-2 bg-muted/30 px-4 pt-1 pb-3 text-sm">
          <p className="text-xs text-muted-foreground">
            {[
              `${bill.people} ${bill.people === 1 ? "person" : "people"}`,
              method && `split ${method.toLowerCase()}`,
              bill.category?.name,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          {bill.shares.length > 0 && (
            <ul className="space-y-1">
              {bill.shares.map((s, i) => (
                <li
                  key={i}
                  className={cn(
                    "flex justify-between gap-3",
                    s.who === "you" && "font-semibold",
                  )}
                >
                  <span className="truncate">{s.name}</span>
                  <span className="tabular">{formatAmount(s.amount)}</span>
                </li>
              ))}
            </ul>
          )}
          {bill.note && (
            <p className="text-xs wrap-break-word text-muted-foreground">
              {bill.note}
            </p>
          )}
          {showRunning && (
            <p className="text-xs text-muted-foreground">
              Balance after this: {balanceText(bill.balanceAfter, owner)}
            </p>
          )}
        </div>
      )}
    </li>
  );
}

export function PaymentRow({
  payment,
  owner,
  showRunning,
}: {
  payment: Extract<Activity, { kind: "settlement" }>;
  owner: string;
  showRunning: boolean;
}) {
  const youPaid = payment.direction === "you_paid";
  return (
    <li className="flex items-center gap-3 px-4 py-3">
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-income/10 text-income">
        <HandCoins className="size-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">
          {youPaid ? `You paid ${owner}` : `${owner} paid you`}
        </p>
        <p className="truncate text-xs text-muted-foreground">
          {[
            dayLabel(payment.date),
            payment.note,
            payment.status === "pending" &&
              `waiting for ${youPaid ? owner : "you"} to confirm`,
            showRunning && balanceText(payment.balanceAfter, owner),
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </div>
      <span
        className={cn(
          "tabular shrink-0 font-semibold",
          payment.status === "pending"
            ? "text-muted-foreground"
            : "text-income",
        )}
      >
        {formatAmount(payment.amount)}
      </span>
    </li>
  );
}
