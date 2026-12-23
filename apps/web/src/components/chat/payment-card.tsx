import { Check, HandCoins } from "lucide-react";

import { PaymentStatus } from "@/components/split/payment-status";
import { Button } from "@/components/ui/button";
import type { ChatMessage } from "@/lib/chat/chat-api";
import { formatAmount } from "@/lib/format";
import { cn } from "@/lib/utils";

import type { CardActions } from "./bill-actions";

/** A payment between two people, as a receipt-like card. "I've paid" waits on
 * it for the other person, who confirms it right here. */
export function SettlementCard({
  msg,
  meId,
  actions,
}: {
  msg: ChatMessage;
  meId: number | undefined;
  actions: CardActions;
}) {
  const { from, to, amount, removed, status = "confirmed" } = msg.meta;
  const st = msg.settlement;
  const counts = !removed && status === "confirmed";
  const name = (w?: { userId: number | null; name: string }) =>
    w?.userId === meId ? "You" : (w?.name ?? "Someone");
  return (
    <div
      className={cn(
        "chat-pop w-[min(20rem,80vw)] space-y-3 overflow-hidden rounded-3xl border bg-card p-3 shadow-sm",
        removed && "opacity-70",
      )}
    >
      <div className="flex items-center gap-3">
        <span
          className={cn(
            "grid size-11 shrink-0 place-items-center rounded-2xl",
            counts
              ? "bg-income/15 text-income"
              : "bg-muted text-muted-foreground",
          )}
        >
          <HandCoins className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
            {removed ? "Payment removed" : "Payment"}
          </p>
          <p className="line-clamp-2 text-sm">
            <span className="font-medium">{name(from)}</span> paid{" "}
            <span className="font-medium">
              {to?.userId === meId ? "you" : name(to)}
            </span>
          </p>
        </div>
        <span
          className={cn(
            "tabular shrink-0 text-lg font-bold",
            counts ? "text-income" : "text-muted-foreground",
            (removed || status === "rejected") && "line-through",
          )}
        >
          {formatAmount(amount)}
        </span>
      </div>
      {!removed && status !== "confirmed" && (
        <PaymentStatus
          status={status}
          waitingFor={to?.userId === meId ? "you" : (to?.name ?? "them")}
        />
      )}
      {st?.canConfirm && !removed && (
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="outline"
            className="flex-1"
            disabled={actions.busy}
            onClick={() => actions.answerPayment(st.id, "reject")}
          >
            Not received
          </Button>
          <Button
            size="sm"
            className="flex-1"
            disabled={actions.busy}
            onClick={() => actions.answerPayment(st.id, "confirm")}
          >
            <Check /> Confirm payment
          </Button>
        </div>
      )}
    </div>
  );
}
