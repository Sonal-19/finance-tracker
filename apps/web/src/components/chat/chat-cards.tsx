import { AlertTriangle, CheckCircle2, Receipt } from "lucide-react";

import { ICONS } from "@/components/common/category-icon";
import { PersonAvatar } from "@/components/split/split-common";
import type { ChatMessage } from "@/lib/chat/chat-api";
import { formatAmount, shortDate } from "@/lib/format";
import { cn } from "@/lib/utils";

import {
  BillActions,
  type CardActions,
  type CardOverlay,
} from "./bill-actions";
import { BillUpdateCard } from "./bill-update-card";

/** A shared bill, drawn like a photo someone posted in the chat: a coloured
 * header with the amount, then who paid, everyone's share and what it means
 * for the viewer, plus agree / dispute / resolve / pay right on the card. */
export function SplitMediaCard({
  msg,
  actions,
  overlay,
  canPay,
  meId,
}: {
  msg: ChatMessage;
  meId: number | undefined;
  actions: CardActions;
  overlay: CardOverlay;
  canPay: boolean;
}) {
  const s = msg.split;
  const action = msg.meta.action ?? "created";

  // Deleted, or the split is gone: a muted stub from what the card saved.
  if (!s || action === "deleted") {
    return (
      <div className="flex w-[min(19rem,78vw)] items-center gap-3 rounded-2xl border border-dashed bg-muted/40 p-3 text-muted-foreground">
        <Receipt className="size-5 shrink-0" />
        <div className="min-w-0">
          <p className="truncate text-sm line-through">
            {msg.meta.description}
          </p>
          <p className="text-xs">
            {action === "deleted"
              ? `${msg.mine ? "You" : (msg.sender?.name ?? "Someone")} deleted this bill`
              : "No longer shared"}{" "}
            · {formatAmount(msg.meta.total)}
          </p>
        </div>
      </div>
    );
  }

  // A later edit: what it changed, old → new.
  if (action === "updated")
    return (
      <BillUpdateCard
        msg={msg}
        s={s}
        meId={meId}
        actions={actions}
        overlay={overlay}
        canPay={canPay}
      />
    );

  const color = s.category?.color ?? "#0d9488";
  const Icon = (s.category && ICONS[s.category.icon]) || Receipt;
  const owe = s.myEffect < 0;
  const others = s.shares.length;

  return (
    <article className="chat-pop w-[min(20rem,80vw)] overflow-hidden rounded-3xl border bg-card shadow-sm">
      {/* The "photo": category colour, darkened so white text stays readable. */}
      <header
        className="relative flex items-end gap-3 px-4 pt-4 pb-3 text-white"
        style={{
          background: `linear-gradient(135deg, color-mix(in oklab, ${color} 78%, black) 0%, color-mix(in oklab, ${color} 45%, black) 100%)`,
        }}
      >
        <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-white/15 ring-1 ring-white/25 backdrop-blur">
          <Icon className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-medium tracking-wide text-white/80 uppercase">
            {s.category?.name ?? "Shared bill"} · {shortDate(s.date)}
          </p>
          <p className="tabular text-2xl leading-tight font-bold">
            {formatAmount(s.total)}
          </p>
        </div>
        <span
          aria-hidden
          className="pointer-events-none absolute -top-8 -right-6 size-24 rounded-full bg-white/10"
        />
      </header>

      <div className="space-y-3 p-4">
        <div>
          <h3 className="font-semibold leading-snug">{s.description}</h3>
          <p className="text-xs text-muted-foreground">
            Paid by {s.paidBy.isMe ? "you" : s.paidBy.name} · split {others} way
            {others === 1 ? "" : "s"}
          </p>
        </div>

        <ul className="space-y-1.5">
          {s.shares.slice(0, 5).map((sh, i) => (
            <li
              key={`${sh.name}-${i}`}
              className="flex items-center gap-2 text-sm"
            >
              <PersonAvatar
                name={sh.name}
                id={sh.name.length + i}
                className="size-6 text-[10px]"
              />
              <span
                className={cn(
                  "min-w-0 flex-1 truncate",
                  sh.isMe && "font-medium",
                )}
              >
                {sh.isMe ? "You" : sh.name}
              </span>
              <span className="tabular text-muted-foreground">
                {sh.percent !== null && `${+sh.percent.toFixed(2)}% · `}
                {formatAmount(sh.amount)}
              </span>
            </li>
          ))}
          {s.shares.length > 5 && (
            <li className="text-xs text-muted-foreground">
              +{s.shares.length - 5} more
            </li>
          )}
        </ul>

        {s.myEffect !== 0 && (
          <div
            className={cn(
              "flex items-center justify-between rounded-2xl px-3 py-2 text-sm",
              owe ? "bg-expense/10" : "bg-income/10",
            )}
          >
            <span className="text-muted-foreground">
              {owe ? "You owe" : "You get back"}
              {s.awaiting.length > 0 && " once agreed"}
            </span>
            <span
              className={cn(
                "tabular font-semibold",
                owe ? "text-expense" : "text-income",
              )}
            >
              {owe ? "−" : "+"}
              {formatAmount(Math.abs(s.myEffect))}
            </span>
          </div>
        )}

        <BillActions
          s={s}
          actions={actions}
          overlay={overlay}
          canPay={canPay}
        />
      </div>
    </article>
  );
}

/** A dispute step, centred like a system notice. */
export function DisputeNotice({ msg }: { msg: ChatMessage }) {
  const who = msg.mine ? "You" : (msg.sender?.name ?? "Someone");
  const { step, description, reason } = msg.meta;
  return (
    <div
      className={cn(
        "mx-auto flex max-w-88 items-start gap-2 rounded-2xl px-3 py-2 text-xs",
        step === "opened" ? "bg-warning/10" : "bg-muted text-muted-foreground",
      )}
    >
      {step === "opened" ? (
        <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-warning" />
      ) : (
        <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-income" />
      )}
      <p>
        {step === "opened" ? (
          <>
            <span className="font-medium">{who}</span> disputed “{description}”
            {reason ? `: ${reason}` : ""}
          </>
        ) : step === "resolved" ? (
          <>
            <span className="font-medium">{who}</span> resolved the dispute on “
            {description}”
          </>
        ) : (
          <>
            <span className="font-medium">{who}</span> withdrew the dispute on “
            {description}”
          </>
        )}
      </p>
    </div>
  );
}
