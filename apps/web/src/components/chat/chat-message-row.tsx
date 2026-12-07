import { format } from "date-fns";
import {
  AlertCircle,
  Check,
  CheckCheck,
  Clock,
  RotateCcw,
  X,
} from "lucide-react";
import type { ChatMessage } from "@/lib/chat/chat-api";
import { discardOp, retryOp } from "@/lib/chat/chat-sync";
import { cn } from "@/lib/utils";
import {
  type CardActions,
  type CardOverlay,
  DisputeNotice,
  SettlementCard,
  SplitMediaCard,
} from "./chat-cards";
import type { Pending } from "./chat-timeline";
import { HoverMenu, QuoteBlock } from "./message-bars";

export const time = (d: string | Date) => format(new Date(d), "h:mm a");

export function MessageRow({
  msg,
  first,
  last,
  group,
  tick,
  meId,
  actions,
  overlay,
  canPay,
  chatKey,
}: {
  msg: ChatMessage;
  first: boolean;
  last: boolean;
  group: boolean;
  tick: Tick;
  meId: number | undefined;
  actions: CardActions;
  overlay: CardOverlay;
  canPay: boolean;
  chatKey: string;
}) {
  if (msg.kind === "dispute")
    return (
      <div className="chat-in group flex items-center justify-center gap-1 py-1">
        <DisputeNotice msg={msg} />
        <HoverMenu msg={msg} chatKey={chatKey} inline />
      </div>
    );
  if (msg.kind === "split" || msg.kind === "settlement") {
    const updated = msg.meta.action === "updated";
    return (
      <div
        className={cn(
          "chat-in group flex flex-col py-1",
          msg.mine ? "items-end" : "items-start",
        )}
      >
        {group && !msg.mine && !updated && (
          <span className="mb-1 px-2 text-[11px] font-medium text-muted-foreground">
            {msg.sender?.name}
          </span>
        )}
        {msg.kind === "split" ? (
          <SplitMediaCard
            msg={msg}
            actions={actions}
            overlay={overlay}
            canPay={canPay}
          />
        ) : (
          <SettlementCard msg={msg} meId={meId} />
        )}
        <span className="mt-0.5 flex items-center gap-1 px-2 text-[10px] text-muted-foreground">
          {time(msg.createdAt)}
          <HoverMenu msg={msg} chatKey={chatKey} inline />
        </span>
      </div>
    );
  }
  if (msg.kind === "system")
    return (
      <p className="py-1 text-center text-xs text-muted-foreground">
        {msg.body}
      </p>
    );

  return (
    <div
      className={cn(
        "chat-in flex flex-col",
        msg.mine ? "items-end" : "items-start",
        first && "mt-2",
      )}
    >
      {group && !msg.mine && first && (
        <span className="mb-0.5 px-3 text-[11px] font-medium text-primary">
          {msg.sender?.name}
        </span>
      )}
      <Bubble mine={msg.mine} first={first} last={last} deleted={msg.deleted}>
        {msg.replyTo && !msg.deleted && (
          <QuoteBlock quote={msg.replyTo} chatKey={chatKey} onMine={msg.mine} />
        )}
        {msg.deleted ? (
          <span className="italic opacity-70">
            {msg.mine ? "You deleted this message" : "This message was deleted"}
          </span>
        ) : (
          msg.body
        )}
        <Meta>
          <span className="opacity-70">{time(msg.createdAt)}</span>
          {msg.mine && !msg.deleted && <Ticks tick={tick} />}
        </Meta>
        <HoverMenu msg={msg} chatKey={chatKey} />
      </Bubble>
    </div>
  );
}

function Bubble({
  mine,
  first,
  last,
  deleted,
  children,
}: {
  mine: boolean;
  first: boolean;
  last: boolean;
  deleted?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "group relative max-w-[min(32rem,82%)] rounded-3xl px-3.5 py-2 text-[15px] leading-snug whitespace-pre-wrap wrap-break-word shadow-sm",
        mine
          ? "bg-primary text-primary-foreground"
          : "bg-card text-card-foreground ring-1 ring-border",
        mine && !first && "rounded-tr-lg",
        mine && !last && "rounded-br-lg",
        !mine && !first && "rounded-tl-lg",
        !mine && !last && "rounded-bl-lg",
        deleted && "opacity-70",
      )}
    >
      {children}
    </div>
  );
}

export type Tick = "sent" | "delivered" | "seen";

/** ✓ sent, ✓✓ delivered (faint), ✓✓ seen (solid, bold). */
export function Ticks({ tick }: { tick: Tick }) {
  if (tick === "sent")
    return <Check className="size-3.5 opacity-70" aria-label="Sent" />;
  if (tick === "delivered")
    return (
      <CheckCheck className="size-3.5 opacity-60" aria-label="Delivered" />
    );
  return <CheckCheck className="size-3.5" strokeWidth={3} aria-label="Seen" />;
}

function Meta({ children }: { children: React.ReactNode }) {
  return (
    <span className="float-right mt-1.5 ml-2 inline-flex translate-y-0.5 items-center gap-0.5 text-[10px]">
      {children}
    </span>
  );
}

export function PendingBubble({ op }: { op: Pending }) {
  const failed = op.status === "failed";
  return (
    <div className="chat-in mt-1 flex flex-col items-end">
      <Bubble mine first last>
        {op.reply && <QuoteBlock quote={op.reply} onMine />}
        {op.body}
        <Meta>
          <span className="opacity-70">{time(op.at)}</span>
          {failed ? (
            <AlertCircle className="size-3.5" aria-label="Not sent" />
          ) : (
            <Clock className="size-3 opacity-70" aria-label="Sending" />
          )}
        </Meta>
      </Bubble>
      {failed && (
        <div className="mt-1 flex items-center gap-2 text-xs text-destructive">
          <span>{op.error ?? "Not sent"}</span>
          <button
            type="button"
            className="inline-flex items-center gap-1 font-medium underline"
            onClick={() => retryOp(op.id)}
          >
            <RotateCcw className="size-3" /> Retry
          </button>
          <button
            type="button"
            className="inline-flex items-center gap-1 text-muted-foreground underline"
            onClick={() => discardOp(op.id)}
          >
            <X className="size-3" /> Discard
          </button>
        </div>
      )}
    </div>
  );
}
