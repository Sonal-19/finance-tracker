import { Link } from "@tanstack/react-router";
import { AlertTriangle, Check, HandCoins, Receipt, X } from "lucide-react";
import { useState } from "react";

import { SectionCard } from "@/components/app/section-card";
import { Button } from "@/components/ui/button";
import {
  useAgreeSplit,
  useAnswerSettlement,
  useDisputeSplit,
  usePendingSettlements,
} from "@/hooks/use-split-answers";
import { useSharedSplits } from "@/hooks/use-splits";
import { formatAmount, shortDate } from "@/lib/format";

import { type Disputable, DisputeSheet } from "./dispute-sheet";
import { PaymentStatus } from "./payment-status";

/**
 * What waits for the user, with the answer one tap away: payments to confirm
 * and bills to agree to (from everyone, or only the `userId` a person page is
 * about), then their own payments others still have to confirm.
 */
export function NeedsYou({ userId }: { userId?: number }) {
  const { data: payments } = usePendingSettlements();
  const { data: shared = [] } = useSharedSplits();
  const answer = useAnswerSettlement();
  const agree = useAgreeSplit();
  const dispute = useDisputeSplit();
  const [disputing, setDisputing] = useState<Disputable | null>(null);

  const mine = <T extends { userId: number | null }>(xs: T[] = []) =>
    xs.filter((x) => userId === undefined || x.userId === userId);
  const toConfirm = mine(payments?.toConfirm);
  const waiting = mine(payments?.waiting);
  const bills = shared.filter(
    (s) =>
      s.agreement === "awaiting" &&
      (userId === undefined || s.ownerId === userId),
  );
  if (!toConfirm.length && !waiting.length && !bills.length) return null;

  return (
    <SectionCard
      title={toConfirm.length || bills.length ? "Needs your answer" : "Pending"}
    >
      <ul className="-my-2.5 divide-y">
        {toConfirm.map((p) => (
          <Row
            key={`p${p.id}`}
            icon={<HandCoins className="size-4" />}
            title={`${p.name} says they paid you`}
            amount={p.amount}
            sub={[shortDate(p.date), p.note, "counts once you confirm"]}
            chatWith={p.userId}
          >
            <Button
              variant="ghost"
              size="sm"
              disabled={answer.isPending}
              onClick={() => answer.mutate({ id: p.id, answer: "reject" })}
            >
              <X /> Not received
            </Button>
            <Button
              size="sm"
              disabled={answer.isPending}
              onClick={() => answer.mutate({ id: p.id, answer: "confirm" })}
            >
              <Check /> Confirm payment
            </Button>
          </Row>
        ))}
        {bills.map((s) => (
          <Row
            key={`s${s.id}`}
            icon={<Receipt className="size-4" />}
            title={`${s.ownerName} added “${s.description}”`}
            amount={s.myShare}
            sub={[
              shortDate(s.date),
              `your share of ${formatAmount(s.total)}`,
              s.dispute === "open"
                ? "you disputed it"
                : "counts once you agree",
            ]}
            chatWith={s.ownerId}
          >
            {s.dispute !== "open" && (
              <Button variant="ghost" size="sm" onClick={() => setDisputing(s)}>
                <AlertTriangle /> Dispute
              </Button>
            )}
            <Button
              size="sm"
              disabled={agree.isPending}
              onClick={() => agree.mutate(s.id)}
            >
              <Check /> Agree
            </Button>
          </Row>
        ))}
        {waiting.map((p) => (
          <Row
            key={`w${p.id}`}
            icon={<HandCoins className="size-4" />}
            title={`You paid ${p.name}`}
            amount={p.amount}
            sub={[shortDate(p.date), p.note]}
            chatWith={p.userId}
          >
            <PaymentStatus status="pending" waitingFor={p.name} />
          </Row>
        ))}
      </ul>
      <DisputeSheet
        split={disputing}
        onClose={() => setDisputing(null)}
        onSubmit={(reason) => {
          if (!disputing) return;
          dispute.mutate({ id: disputing.id, reason });
          setDisputing(null);
        }}
      />
    </SectionCard>
  );
}

function Row({
  icon,
  title,
  amount,
  sub,
  chatWith,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  amount: number;
  sub: (string | null)[];
  chatWith: number | null;
  children: React.ReactNode;
}) {
  return (
    <li className="flex flex-wrap items-center gap-3 py-2.5">
      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-accent text-accent-foreground">
        {icon}
      </span>
      <div className="min-w-0 flex-1 basis-40">
        <p className="text-sm font-medium wrap-break-word">
          {title} · <span className="tabular">{formatAmount(amount)}</span>
        </p>
        <p className="text-xs wrap-break-word text-muted-foreground">
          {sub.filter(Boolean).join(" · ")}
          {chatWith && (
            <>
              {" · "}
              <Link
                to="/chat/$key"
                params={{ key: `u${chatWith}` }}
                className="text-primary hover:underline"
              >
                Chat
              </Link>
            </>
          )}
        </p>
      </div>
      <div className="ml-auto flex items-center gap-2">{children}</div>
    </li>
  );
}
