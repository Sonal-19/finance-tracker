import { upiLink } from "$/lib/utils/upi";
import { Link } from "@tanstack/react-router";
import { ChevronDown, Copy, HandCoins, Smartphone } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { useState } from "react";
import { toast } from "sonner";

import { ResponsiveSheet } from "@/components/common/responsive-sheet";
import { PersonFace } from "@/components/split/person-face";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { RoomBalance } from "@/lib/chat/chat-api";
import { formatAmount, fromAmount, toAmount } from "@/lib/format";
import { cn } from "@/lib/utils";

const settled = (n: number) => Math.abs(n) < 1;

/** Always-visible strip under the chat header: who owes whom right now, with
 * Pay (UPI) for whoever owes and the breakdown one tap away. */
export function BalanceBar({
  balance,
  isGroupOwner,
  onPay,
  onSettle,
  onSettleMember,
}: {
  balance: RoomBalance;
  isGroupOwner: boolean;
  onPay: (amount: number) => void;
  onSettle: () => void;
  onSettleMember: (m: RoomBalance["members"][number]) => void;
}) {
  const [open, setOpen] = useState(false);
  const { net, other } = balance;
  const first = other.name.split(" ")[0];
  const owe = net < 0;
  const groupOwner = balance.kind === "group" && isGroupOwner;

  const text = settled(net)
    ? "All settled up"
    : groupOwner
      ? net > 0
        ? "The group owes you"
        : "You owe the group"
      : owe
        ? `You owe ${first}`
        : `${first} owes you`;

  return (
    <div className="border-b bg-card/80 backdrop-blur-lg">
      <div className="flex items-center gap-2 px-3 py-2">
        <button
          type="button"
          className="flex min-w-0 flex-1 items-center gap-2 text-left"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
        >
          <span
            className={cn(
              "grid size-8 shrink-0 place-items-center rounded-full",
              settled(net)
                ? "bg-muted text-muted-foreground"
                : owe
                  ? "bg-expense/15 text-expense"
                  : "bg-income/15 text-income",
            )}
          >
            <HandCoins className="size-4" />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-xs text-muted-foreground">
              {text}
            </span>
            {!settled(net) && (
              <span
                className={cn(
                  "tabular block text-base leading-tight font-bold",
                  owe ? "text-expense" : "text-income",
                )}
              >
                {formatAmount(Math.abs(net))}
              </span>
            )}
          </span>
          <ChevronDown
            className={cn(
              "size-4 shrink-0 text-muted-foreground transition-transform",
              open && "rotate-180",
            )}
          />
        </button>
        {owe && !groupOwner && other.upiId && (
          <Button size="sm" onClick={() => onPay(Math.abs(net))}>
            <Smartphone /> Pay
          </Button>
        )}
        {!settled(net) && (
          <Button size="sm" variant="outline" onClick={onSettle}>
            Settle
          </Button>
        )}
      </div>

      {open && (
        <div className="chat-in space-y-2 border-t px-4 py-3 text-sm">
          {!groupOwner && (
            <>
              <Row
                label="From your bills with them"
                value={balance.fromMyBooks}
              />
              <Row
                label={`From ${first}'s bills with you`}
                value={balance.fromTheirBooks}
              />
            </>
          )}
          {groupOwner &&
            balance.members.map((m) => (
              <div key={m.personId} className="flex items-center gap-2">
                <PersonFace
                  name={m.name}
                  personId={m.personId}
                  className="size-6 text-[10px]"
                />
                <span className="min-w-0 flex-1 truncate">{m.name}</span>
                <Amount value={m.net} />
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 px-2 text-xs"
                  disabled={settled(m.net)}
                  onClick={() => onSettleMember(m)}
                >
                  Settle
                </Button>
              </div>
            ))}
          <p className="text-xs text-muted-foreground">
            {groupOwner
              ? "Overall with each member, across all bills and groups, the same as the group page. Payments anyone records count here."
              : balance.kind === "group"
                ? `Everything between you and ${first}, this group and any other bills, the same as your chat with ${first}. Payments either of you records count here.`
                : `Every bill and payment between you, whoever recorded it. Your group chats with ${first} show this same number.`}
          </p>
          {owe && !other.upiId && (
            <p className="text-xs text-muted-foreground">
              {first} hasn't added a UPI ID yet, so pay them another way and
              record it with Settle.
            </p>
          )}
          {!owe && !settled(net) && !balance.myUpiId && (
            <p className="text-xs text-muted-foreground">
              Add your UPI ID in{" "}
              <Link to="/settings" className="text-primary underline">
                Settings
              </Link>{" "}
              so people can pay you straight from the chat.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function Amount({ value }: { value: number }) {
  if (settled(value))
    return <span className="text-muted-foreground">settled</span>;
  return (
    <span
      className={cn(
        "tabular font-medium",
        value > 0 ? "text-income" : "text-expense",
      )}
    >
      {value > 0 ? "+" : "−"}
      {formatAmount(Math.abs(value))}
    </span>
  );
}

function Row({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-muted-foreground">{label}</span>
      <Amount value={value} />
    </div>
  );
}

export type PayTarget = {
  upiId: string;
  name: string;
  amount: number;
  note: string;
};

/** Pay someone's UPI ID: a QR to scan and the ID to copy. No `upi://` intent
 * is ever opened (NPCI blocks payments started from links); nothing moves
 * through the app, "I've paid" records it afterwards. */
export function PaySheet({
  value,
  onClose,
  onPaid,
}: {
  value: PayTarget | null;
  onClose: () => void;
  onPaid: (amount: number) => void;
}) {
  const [text, setText] = useState("");
  const [last, setLast] = useState(value);
  if (value !== last) {
    setLast(value);
    if (value)
      setText(value.amount > 0 ? String(fromAmount(value.amount)) : "");
  }
  const amount = toAmount(Number(text) || 0);
  const link = value
    ? upiLink({
        id: value.upiId,
        payeeName: value.name,
        amount,
        note: value.note,
      })
    : "";

  return (
    <ResponsiveSheet
      open={!!value}
      onOpenChange={(o) => !o && onClose()}
      title={value ? `Pay ${value.name}` : "Pay"}
      description="Scan the QR or copy the UPI ID into any UPI app, then record it here."
    >
      {value && (
        <div className="space-y-4">
          <div className="flex flex-col items-center gap-3">
            {/* QR codes need dark-on-light to scan, whatever the theme. */}
            <div className="rounded-2xl bg-white p-3">
              <QRCodeSVG value={link} size={168} marginSize={0} />
            </div>
            <button
              type="button"
              className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(value.upiId);
                  toast.success("UPI ID copied");
                } catch {
                  toast.error("Couldn't copy");
                }
              }}
            >
              <span className="tabular">{value.upiId}</span>
              <Copy className="size-3.5" />
            </button>
          </div>
          <Input
            inputMode="decimal"
            aria-label="Amount in rupees"
            placeholder="Amount (₹)"
            value={text}
            onChange={(e) => {
              const v = e.target.value.replace(/[^\d.]/g, "");
              if (/^\d{0,8}(\.\d{0,2})?$/.test(v)) setText(v);
            }}
          />
          <Button
            size="lg"
            className="w-full"
            disabled={amount <= 0}
            onClick={() => onPaid(amount)}
          >
            I've paid{amount > 0 ? ` ${formatAmount(amount)}` : ""}
          </Button>
          <p className="text-center text-xs text-muted-foreground">
            {value.name.split(" ")[0]} confirms it before it counts.
          </p>
        </div>
      )}
    </ResponsiveSheet>
  );
}
