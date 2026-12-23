import { HandCoins, Receipt, Trash2 } from "lucide-react";

import { ActionRow } from "@/components/common/action-row";
import { Button } from "@/components/ui/button";
import { attachmentUrl } from "@/hooks/use-attachments";
import { formatAmount, shortDate } from "@/lib/format";
import { cn } from "@/lib/utils";

import { PaymentStatus } from "./payment-status";
import { BillPill } from "./split-common";

// Rows of the person page that aren't plain splits.

/** A payment either way. Only who recorded it can remove it: swipe (or
 * long press) on touch, the bin on desktop. */
export function SettlementRow({
  first,
  date,
  settlement: st,
  onDelete,
}: {
  first: string;
  date: string;
  settlement: {
    direction: "received" | "paid";
    amount: number;
    note: string | null;
    recordedBy: "me" | "them";
    status: "confirmed" | "pending" | "rejected";
    attachments?: { id: number; v: string }[];
  };
  onDelete: () => void;
}) {
  const title =
    st.direction === "received" ? `${first} paid you` : `You paid ${first}`;
  const mine = st.recordedBy === "me";
  const shot = st.attachments?.[0];
  return (
    <ActionRow
      title={title}
      description={`${formatAmount(st.amount)} · ${shortDate(date)}`}
      actions={
        mine
          ? [
              {
                label: "Delete",
                icon: Trash2,
                tone: "destructive",
                swipe: true,
                onSelect: onDelete,
              },
            ]
          : []
      }
    >
      <div className="flex items-center gap-3 bg-card px-4 py-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-accent text-accent-foreground">
          <HandCoins className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{title}</p>
          <p className="truncate text-xs text-muted-foreground">
            {[shortDate(date), st.note, !mine && `recorded by ${first}`]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <PaymentStatus
            status={st.status}
            waitingFor={mine ? first : "you"}
            className="mt-0.5"
          />
        </div>
        {shot && (
          <a
            href={attachmentUrl(shot.id, shot.v)}
            target="_blank"
            rel="noreferrer"
            aria-label="Open payment screenshot"
            className="shrink-0"
          >
            <img
              src={attachmentUrl(shot.id, shot.v)}
              alt=""
              className="size-10 rounded-md border object-cover"
            />
          </a>
        )}
        <span
          className={cn(
            "tabular font-semibold",
            st.status !== "confirmed" && "text-muted-foreground",
            st.status === "rejected" && "line-through",
          )}
        >
          {formatAmount(st.amount)}
        </span>
        {mine && (
          <Button
            variant="ghost"
            size="icon-sm"
            className="swipe-inline"
            aria-label="Delete payment"
            onClick={onDelete}
          >
            <Trash2 />
          </Button>
        )}
      </div>
    </ActionRow>
  );
}

/** A bill the other user added in their own books with you on it. It
 * counts in the balance, so it's listed; it's theirs to edit. */
export function TheirSplitRow({
  first,
  date,
  effect,
  split,
}: {
  first: string;
  date: string;
  effect: number;
  split: {
    description: string;
    total: number;
    group: string | null;
    paidBy: string | null;
    agreement: "counted" | "awaiting";
    dispute: "open" | "resolved" | "withdrawn" | null;
  };
}) {
  return (
    <div className="flex items-center gap-3 px-4 py-3">
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground">
        <Receipt className="size-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 font-medium">
          <span className="truncate">{split.description}</span>
          {split.dispute === "open" && <BillPill>Disputed</BillPill>}
          {split.agreement === "awaiting" && (
            <BillPill tone="quiet">Not agreed yet</BillPill>
          )}
        </p>
        <p className="truncate text-xs text-muted-foreground">
          {[
            shortDate(date),
            split.group,
            `${split.paidBy ? split.paidBy.split(" ")[0] : "You"} paid ${formatAmount(split.total)}`,
            `added by ${first}`,
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </div>
      <div className="shrink-0 text-right">
        <p className="text-[11px] text-muted-foreground">
          {effect === 0
            ? "not involved"
            : effect > 0
              ? "you lent"
              : "you borrowed"}
        </p>
        {effect !== 0 && (
          <p
            className={cn(
              "tabular text-sm font-semibold",
              effect > 0 ? "text-income" : "text-expense",
            )}
          >
            {formatAmount(Math.abs(effect))}
          </p>
        )}
      </div>
    </div>
  );
}
