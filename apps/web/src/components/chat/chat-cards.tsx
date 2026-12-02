import {
  AlertTriangle,
  CheckCircle2,
  HandCoins,
  Pencil,
  Receipt,
  Smartphone,
  Undo2,
} from "lucide-react";
import { ICONS } from "@/components/common/category-icon";
import { PersonAvatar } from "@/components/split/split-common";
import { Button } from "@/components/ui/button";
import type { ChatMessage, SplitCard } from "@/lib/chat/chat-api";
import { formatAmount, shortDate } from "@/lib/format";
import { cn } from "@/lib/utils";

/** What a split card can ask the room to do. */
export type CardActions = {
  dispute: (split: SplitCard) => void;
  withdraw: (split: SplitCard) => void;
  resolve: (split: SplitCard, userId: number) => void;
  edit: (split: SplitCard) => void;
  pay: (amount: number, note: string) => void;
};

/** Dispute state with this device's unsent steps applied on top. */
export type CardOverlay = {
  myDispute: "open" | "withdrawn" | null;
  resolving: Set<number>;
};

/** A shared bill, drawn like a photo someone posted in the chat: a coloured
 * header with the amount, then who paid, everyone's share and what it means
 * for the viewer, plus dispute / resolve / pay right on the card. */
export function SplitMediaCard({
  msg,
  actions,
  overlay,
  canPay,
}: {
  msg: ChatMessage;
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
            {action === "deleted" ? "Deleted" : "No longer shared"} ·{" "}
            {formatAmount(msg.meta.total)}
          </p>
        </div>
      </div>
    );
  }

  // A later edit: one line pointing at the bill's current state.
  if (action === "updated") {
    return (
      <div className="flex w-[min(19rem,78vw)] items-center gap-2.5 rounded-2xl border bg-card px-3 py-2 text-sm">
        <Pencil className="size-4 shrink-0 text-muted-foreground" />
        <p className="min-w-0 flex-1 truncate">
          <span className="text-muted-foreground">Updated</span>{" "}
          <span className="font-medium">{s.description}</span>
        </p>
        <span className="tabular shrink-0 font-semibold">
          {formatAmount(s.total)}
        </span>
      </div>
    );
  }

  const color = s.category?.color ?? "#0d9488";
  const Icon = (s.category && ICONS[s.category.icon]) || Receipt;
  const myDispute =
    overlay.myDispute ?? (s.myDispute === "open" ? "open" : null);
  const open = s.disputes.filter(
    (d) => d.status === "open" && !overlay.resolving.has(d.userId),
  );
  const resolved = s.disputes.filter(
    (d) => d.status === "resolved" || overlay.resolving.has(d.userId),
  );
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

        {/* Disputes: the participant's own, or every open one for the owner. */}
        {s.role === "participant" && myDispute === "open" && (
          <p className="flex items-start gap-2 rounded-2xl bg-warning/10 px-3 py-2 text-xs">
            <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-warning" />
            <span>
              You disputed this.{" "}
              {s.disputes.find((d) => d.status === "open")?.reason ?? ""}
            </span>
          </p>
        )}
        {s.role === "owner" &&
          open.map((d) => (
            <div
              key={d.userId}
              className="space-y-2 rounded-2xl bg-warning/10 px-3 py-2 text-xs"
            >
              <p className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-warning" />
                <span>
                  <span className="font-medium">{d.name}</span> disputed:{" "}
                  {d.reason}
                </span>
              </p>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 flex-1"
                  onClick={() => actions.edit(s)}
                >
                  <Pencil /> Edit bill
                </Button>
                <Button
                  size="sm"
                  className="h-7 flex-1"
                  onClick={() => actions.resolve(s, d.userId)}
                >
                  <CheckCircle2 /> Resolve
                </Button>
              </div>
            </div>
          ))}
        {s.role === "owner" && !open.length && resolved.length > 0 && (
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <CheckCircle2 className="size-3.5 text-income" /> Dispute resolved
          </p>
        )}

        {s.role === "participant" && (
          <div className="flex gap-2">
            {myDispute === "open" ? (
              <Button
                size="sm"
                variant="outline"
                className="flex-1"
                onClick={() => actions.withdraw(s)}
              >
                <Undo2 /> Withdraw dispute
              </Button>
            ) : (
              <Button
                size="sm"
                variant="outline"
                className="flex-1"
                onClick={() => actions.dispute(s)}
              >
                <AlertTriangle /> Dispute
              </Button>
            )}
            {owe && canPay && (
              <Button
                size="sm"
                className="flex-1"
                onClick={() => actions.pay(Math.abs(s.myEffect), s.description)}
              >
                <Smartphone /> Pay
              </Button>
            )}
          </div>
        )}
        {s.role === "owner" && !open.length && (
          <Button
            size="sm"
            variant="ghost"
            className="h-7 w-full text-muted-foreground"
            onClick={() => actions.edit(s)}
          >
            <Pencil /> Edit bill
          </Button>
        )}
      </div>
    </article>
  );
}

/** A payment between two people, as a receipt-like card. */
export function SettlementCard({
  msg,
  meId,
}: {
  msg: ChatMessage;
  meId: number | undefined;
}) {
  const { from, to, amount, removed } = msg.meta;
  const name = (w?: { userId: number | null; name: string }) =>
    w?.userId === meId ? "You" : (w?.name ?? "Someone");
  return (
    <div
      className={cn(
        "chat-pop flex w-[min(19rem,78vw)] items-center gap-3 overflow-hidden rounded-3xl border bg-card p-3 shadow-sm",
        removed && "opacity-70",
      )}
    >
      <span
        className={cn(
          "grid size-11 shrink-0 place-items-center rounded-2xl",
          removed
            ? "bg-muted text-muted-foreground"
            : "bg-income/15 text-income",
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
          <span className="font-medium">{name(to)}</span>
        </p>
      </div>
      <span
        className={cn(
          "tabular shrink-0 text-lg font-bold",
          removed ? "text-muted-foreground line-through" : "text-income",
        )}
      >
        {formatAmount(amount)}
      </span>
    </div>
  );
}

/** A dispute step, centred like a system notice. */
export function DisputeNotice({ msg }: { msg: ChatMessage }) {
  const who = msg.mine ? "You" : (msg.sender?.name ?? "Someone");
  const { step, description, reason } = msg.meta;
  return (
    <div
      className={cn(
        "mx-auto flex max-w-[22rem] items-start gap-2 rounded-2xl px-3 py-2 text-xs",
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
