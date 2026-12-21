import { Link } from "@tanstack/react-router";
import { ArrowLeft, WifiOff } from "lucide-react";
import { useState } from "react";

import { CategoryIcon } from "@/components/common/category-icon";
import { ResponsiveSheet } from "@/components/common/responsive-sheet";
import { PersonFace } from "@/components/split/person-face";
import { PersonAvatar } from "@/components/split/split-common";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  type RoomBalance,
  type RoomData,
  type SplitCard,
  useRoomPresence,
} from "@/lib/chat/chat-api";
import { formatAmount } from "@/lib/format";
import { cn } from "@/lib/utils";

import { OnlineDot, presenceLabel } from "./presence";
import { TypingLine, useTypers } from "./typing";

export type GroupMember = RoomBalance["members"][number];

/** The group's owner picks who to settle with (same balances as the group
 * page: overall, both sides' records). */
export function MemberPicker({
  open,
  members,
  onClose,
  onPick,
}: {
  open: boolean;
  members: GroupMember[];
  onClose: () => void;
  onPick: (m: GroupMember) => void;
}) {
  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title="Settle up with…"
      description="Overall balance with each member, across all bills."
    >
      <div className="divide-y overflow-hidden rounded-2xl border bg-card">
        {members.map((m) => (
          <button
            key={m.personId}
            type="button"
            className="flex w-full items-center gap-3 px-4 py-3 text-left active:bg-muted md:hover:bg-muted/60"
            onClick={() => onPick(m)}
          >
            <PersonFace
              name={m.name}
              personId={m.personId}
              className="size-8"
            />
            <span className="min-w-0 flex-1 truncate font-medium">
              {m.name}
            </span>
            <span
              className={cn(
                "tabular text-sm",
                m.net === 0
                  ? "text-muted-foreground"
                  : m.net > 0
                    ? "font-semibold text-income"
                    : "font-semibold text-expense",
              )}
            >
              {m.net === 0
                ? "settled"
                : `${m.net > 0 ? "owes you" : "you owe"} ${formatAmount(Math.abs(m.net))}`}
            </span>
          </button>
        ))}
      </div>
    </ResponsiveSheet>
  );
}

export function RoomHeader({
  data,
  chatKey,
  online,
}: {
  data: RoomData;
  chatKey: string;
  online: boolean;
}) {
  const { room, balance } = data;
  const typers = useTypers(chatKey);
  const typing = typers.length > 0;
  const { data: presence = [] } = useRoomPresence(chatKey);
  const nOnline = presence.filter((p) => p.online).length;
  const status =
    room.kind === "direct"
      ? presence[0] && presenceLabel(presence[0])
      : nOnline
        ? `${room.subtitle} · ${nOnline} online`
        : null;
  const sub = typing ? (
    <TypingLine
      names={room.kind === "group" ? typers.map((t) => t.name) : null}
    />
  ) : (
    (status ?? room.subtitle)
  );
  return (
    <header className="pt-safe flex items-center gap-3 border-b bg-card px-2 py-2 md:px-3">
      <Button variant="ghost" size="icon" asChild aria-label="Back to chats">
        <Link to="/chat">
          <ArrowLeft />
        </Link>
      </Button>
      {room.kind === "group" ? (
        <CategoryIcon
          icon={room.icon ?? "users"}
          color={room.color ?? "#0d9488"}
          size="sm"
        />
      ) : (
        <OnlineDot online={!!presence[0]?.online}>
          <PersonAvatar
            name={room.title}
            id={balance.other.id}
            face={room.members.find((m) => m.id === balance.other.id)?.avatar}
            userId={balance.other.id}
            className="size-9"
          />
        </OnlineDot>
      )}
      <div className="min-w-0 flex-1">
        <h1 className="truncate leading-tight font-semibold">{room.title}</h1>
        <p
          className={cn(
            "truncate text-xs",
            typing ? "text-primary" : "text-muted-foreground",
          )}
        >
          {sub}
        </p>
      </div>
      {!online && (
        <span
          className="flex items-center gap-1 rounded-full bg-muted px-2 py-1 text-[11px] text-muted-foreground"
          title="Messages you send now go out when you're back online"
        >
          <WifiOff className="size-3" /> Offline
        </span>
      )}
      {room.kind === "group" && room.isOwner && room.groupId && (
        <Button variant="ghost" size="sm" asChild>
          <Link
            to="/split/groups/$groupId"
            params={{ groupId: String(room.groupId) }}
          >
            Details
          </Link>
        </Button>
      )}
      {(room.kind === "direct" || !room.isOwner) && balance.myPersonId && (
        <Button variant="ghost" size="sm" asChild>
          <Link
            to="/split/people/$personId"
            params={{ personId: String(balance.myPersonId) }}
          >
            Details
          </Link>
        </Button>
      )}
    </header>
  );
}

export function DisputeSheet({
  split,
  onClose,
  onSubmit,
}: {
  split: SplitCard | null;
  onClose: () => void;
  onSubmit: (reason: string) => void;
}) {
  const [reason, setReason] = useState("");
  const [last, setLast] = useState(split);
  if (split !== last) {
    setLast(split);
    setReason("");
  }
  return (
    <ResponsiveSheet
      open={!!split}
      onOpenChange={(o) => !o && onClose()}
      title="Dispute this bill"
      description={
        split
          ? `${split.owner.name} will see this on “${split.description}” and can fix the bill or resolve it.`
          : undefined
      }
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (reason.trim().length >= 2) onSubmit(reason.trim());
        }}
      >
        <Textarea
          autoFocus
          rows={3}
          maxLength={500}
          placeholder="What's wrong? e.g. I only had the starter"
          aria-label="Reason"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
        <Button
          type="submit"
          className="w-full"
          disabled={reason.trim().length < 2}
        >
          Send dispute
        </Button>
      </form>
    </ResponsiveSheet>
  );
}
