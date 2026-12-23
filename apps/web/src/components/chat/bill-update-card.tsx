import { changeLines } from "$/lib/utils/bill-changes";
import { ArrowRight, Pencil } from "lucide-react";

import type { ChatMessage, SplitCard } from "@/lib/chat/chat-api";
import { formatAmount, shortDate } from "@/lib/format";

import {
  BillActions,
  type CardActions,
  type CardOverlay,
} from "./bill-actions";

/** An edit to a bill: who made it and everything it changed, old → new, with
 * the same actions as the bill itself. */
export function BillUpdateCard({
  msg,
  s,
  meId,
  actions,
  overlay,
  canPay,
}: {
  msg: ChatMessage;
  s: SplitCard;
  meId: number | undefined;
  actions: CardActions;
  overlay: CardOverlay;
  canPay: boolean;
}) {
  const lines = changeLines(msg.meta.changes ?? [], {
    meId,
    amount: formatAmount,
    day: shortDate,
  });
  return (
    <article className="chat-pop w-[min(20rem,80vw)] space-y-3 rounded-3xl border bg-card p-4 shadow-sm">
      <header className="flex items-center gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-2xl bg-accent text-accent-foreground">
          <Pencil className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs text-muted-foreground">
            {msg.mine ? "You" : (msg.sender?.name ?? "Someone")} changed a bill
          </p>
          <h3 className="truncate leading-snug font-semibold">
            {msg.meta.description}
          </h3>
        </div>
        <span className="tabular shrink-0 font-semibold">
          {formatAmount(msg.meta.total)}
        </span>
      </header>

      {lines.length > 0 && (
        <dl className="divide-y rounded-2xl bg-muted/50 px-3 text-sm">
          {lines.map((l) => (
            <div key={l.key} className="py-2">
              <dt className="text-xs text-muted-foreground">{l.label}</dt>
              <dd className="tabular flex flex-wrap items-center gap-x-1.5 wrap-anywhere">
                {l.from !== null && (
                  <span className="text-muted-foreground line-through">
                    {l.from}
                  </span>
                )}
                {l.from !== null && l.to !== null && (
                  <ArrowRight
                    aria-label="changed to"
                    className="size-3.5 shrink-0 text-muted-foreground"
                  />
                )}
                {l.to !== null && <span className="font-medium">{l.to}</span>}
              </dd>
            </div>
          ))}
        </dl>
      )}
      <BillActions s={s} actions={actions} overlay={overlay} canPay={canPay} />
    </article>
  );
}
