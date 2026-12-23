import { CircleSlash, Hourglass } from "lucide-react";

import { cn } from "@/lib/utils";

/** "Pending confirmation" / "Not received" for a payment that doesn't count
 * (yet); nothing for a confirmed one. Same words everywhere it shows. */
export function PaymentStatus({
  status,
  waitingFor,
  className,
}: {
  status: "confirmed" | "pending" | "rejected";
  /** Who has to confirm it ("you", or a name). */
  waitingFor: string;
  className?: string;
}) {
  if (status === "confirmed") return null;
  const pending = status === "pending";
  const Icon = pending ? Hourglass : CircleSlash;
  const text = pending
    ? `Pending confirmation from ${waitingFor}`
    : `Not received, says ${waitingFor === "you" ? "you" : waitingFor}`;
  return (
    <p
      className={cn(
        "flex items-center gap-1.5 text-xs",
        pending ? "text-foreground" : "text-muted-foreground",
        className,
      )}
    >
      <Icon
        className={cn("size-3.5 shrink-0", pending && "text-warning")}
        aria-hidden
      />
      {text}
    </p>
  );
}
