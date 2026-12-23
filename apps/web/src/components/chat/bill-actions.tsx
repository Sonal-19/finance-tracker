import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Hourglass,
  Pencil,
  Smartphone,
  Undo2,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import type { SplitCard } from "@/lib/chat/chat-api";

/** What a bill or payment card can ask the room to do. */
export type CardActions = {
  dispute: (split: SplitCard) => void;
  withdraw: (split: SplitCard) => void;
  resolve: (split: SplitCard, userId: number) => void;
  agree: (split: SplitCard) => void;
  edit: (split: SplitCard) => void;
  pay: (amount: number, note: string) => void;
  /** The one who was paid answers "I've paid you". */
  answerPayment: (id: number, answer: "confirm" | "reject") => void;
  /** An agree / confirm is on its way. */
  busy: boolean;
};

/** Dispute state with this device's unsent steps applied on top. */
export type CardOverlay = {
  myDispute: "open" | "withdrawn" | null;
  resolving: Set<number>;
};

/**
 * Where a bill stands and what the viewer can do about it, right on its card:
 * agree or dispute (whoever it was added for, always), withdraw, fix or
 * resolve (its owner), pay.
 */
export function BillActions({
  s,
  actions,
  overlay,
  canPay,
}: {
  s: SplitCard;
  actions: CardActions;
  overlay: CardOverlay;
  canPay: boolean;
}) {
  const disputed =
    (overlay.myDispute ?? (s.myDispute === "open" ? "open" : null)) === "open";
  const open = s.disputes.filter(
    (d) => d.status === "open" && !overlay.resolving.has(d.userId),
  );
  const resolved = s.disputes.some(
    (d) => d.status === "resolved" || overlay.resolving.has(d.userId),
  );
  const owe = s.myEffect < 0;
  const participant = s.role === "participant";
  const waitingFor = s.needsMyAgreement ? [] : s.awaiting;

  return (
    <>
      {s.needsMyAgreement && !disputed && (
        <Note icon={<Hourglass className="text-primary" />} tone="ask">
          <span className="font-medium">Do you agree?</span> It counts in your
          totals only once you do.
        </Note>
      )}
      {waitingFor.length > 0 && (
        <Note icon={<Hourglass />} tone="quiet">
          Waiting for {waitingFor.map((w) => w.name).join(", ")} to agree. It
          counts between you after that.
        </Note>
      )}

      {participant && disputed && (
        <Note icon={<AlertTriangle className="text-warning" />} tone="warn">
          <span className="font-medium">You disputed this.</span>{" "}
          {s.disputes.find((d) => d.isMe)?.reason ?? ""}
        </Note>
      )}
      {open
        .filter((d) => !d.isMe)
        .map((d) => (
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
            {s.role === "owner" && (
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
            )}
          </div>
        ))}
      {!open.length && !disputed && resolved && (
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <CheckCircle2 className="size-3.5 text-income" /> Dispute resolved
        </p>
      )}

      {participant && (
        <div className="flex flex-wrap gap-2">
          {disputed ? (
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
          {s.needsMyAgreement ? (
            <Button
              size="sm"
              className="flex-1"
              disabled={actions.busy}
              onClick={() => actions.agree(s)}
            >
              <Check /> Agree
            </Button>
          ) : (
            owe &&
            canPay && (
              <Button
                size="sm"
                className="flex-1"
                onClick={() => actions.pay(Math.abs(s.myEffect), s.description)}
              >
                <Smartphone /> Pay
              </Button>
            )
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
    </>
  );
}

const TONES = {
  ask: "bg-accent text-accent-foreground",
  quiet: "bg-muted text-muted-foreground",
  warn: "bg-warning/10",
};

function Note({
  icon,
  tone,
  children,
}: {
  icon: React.ReactNode;
  tone: keyof typeof TONES;
  children: React.ReactNode;
}) {
  return (
    <p
      className={`flex items-start gap-2 rounded-2xl px-3 py-2 text-xs [&>svg]:mt-0.5 [&>svg]:size-3.5 [&>svg]:shrink-0 ${TONES[tone]}`}
    >
      {icon}
      <span>{children}</span>
    </p>
  );
}
