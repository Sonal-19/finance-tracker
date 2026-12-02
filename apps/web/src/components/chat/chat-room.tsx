import { Link } from "@tanstack/react-router";
import { format } from "date-fns";
import {
  AlertCircle,
  ArrowDown,
  ArrowLeft,
  Check,
  CheckCheck,
  Clock,
  Copy,
  EyeOff,
  HandCoins,
  MoreHorizontal,
  Plus,
  Receipt,
  RotateCcw,
  SendHorizonal,
  Trash2,
  WifiOff,
  X,
} from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { CategoryIcon } from "@/components/common/category-icon";
import { ResponsiveSheet } from "@/components/common/responsive-sheet";
import { ErrorState, Spinner } from "@/components/common/states";
import {
  SettleSheet,
  type SettleTarget,
} from "@/components/split/settle-sheet";
import { PersonAvatar } from "@/components/split/split-common";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/hooks/use-auth";
import { useAddSettlement } from "@/hooks/use-splits";
import {
  addMessages,
  type ChatMessage,
  deleteMessage,
  ensurePerson,
  fetchOlder,
  hideMessage,
  markRead,
  patchRoom,
  type RoomBalance,
  type RoomData,
  type SplitCard,
  unhideMessage,
  useChatRoom,
  useRoomPresence,
} from "@/lib/chat/chat-api";
import {
  type ChatOp,
  discardOp,
  enqueue,
  pendingDispute,
  pendingResolves,
  retryOp,
  stopTyping,
  typingInput,
  useChatLive,
  useChatOutbox,
  useChatSocket,
} from "@/lib/chat/chat-sync";
import { dayLabel, formatAmount } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useSplitSheet } from "@/stores/split-sheet-store";
import { BalanceBar, PaySheet, type PayTarget } from "./balance-bar";
import {
  type CardActions,
  type CardOverlay,
  DisputeNotice,
  SettlementCard,
  SplitMediaCard,
} from "./chat-cards";
import { OnlineDot, presenceLabel } from "./presence";
import { TypingBubble, TypingLine, useTypers } from "./typing";

type Pending = Extract<ChatOp, { kind: "msg" }>;
type Item =
  | { type: "day"; id: string; label: string }
  | { type: "msg"; id: string; msg: ChatMessage; first: boolean; last: boolean }
  | { type: "pending"; id: string; op: Pending };

const localDay = (d: string | Date) => format(new Date(d), "yyyy-MM-dd");
const time = (d: string | Date) => format(new Date(d), "h:mm a");
/** Bubbles from one sender within this long read as one block. */
const RUN_MS = 5 * 60_000;

/** The timeline: day separators, then messages grouped into runs per sender. */
function buildItems(messages: ChatMessage[], pending: Pending[]): Item[] {
  const items: Item[] = [];
  let day = "";
  const all = [
    ...messages.map((m) => ({ at: m.createdAt, m, p: null })),
    ...pending.map((p) => ({ at: p.at, m: null, p })),
  ];
  for (let i = 0; i < all.length; i++) {
    const { at, m, p } = all[i]!;
    const d = localDay(at);
    if (d !== day) {
      day = d;
      items.push({ type: "day", id: `d${d}`, label: dayLabel(d) });
    }
    if (p) {
      items.push({ type: "pending", id: `p${p.id}`, op: p });
      continue;
    }
    const msg = m!;
    const prev = all[i - 1]?.m;
    const next = all[i + 1]?.m;
    const same = (o: ChatMessage | null | undefined) =>
      !!o &&
      o.kind === "text" &&
      msg.kind === "text" &&
      o.sender?.id === msg.sender?.id &&
      localDay(o.createdAt) === d &&
      Math.abs(
        new Date(o.createdAt).getTime() - new Date(msg.createdAt).getTime(),
      ) < RUN_MS;
    items.push({
      type: "msg",
      id: `m${msg.id}`,
      msg,
      first: !same(prev),
      last: !same(next) && !all[i + 1]?.p,
    });
  }
  return items;
}

export function ChatRoom({ chatKey }: { chatKey: string }) {
  useChatSocket();
  const { user } = useAuth();
  const connected = useChatLive((s) => s.connected);
  const { data, error, isLoading } = useChatRoom(chatKey, !connected);
  const allOps = useChatOutbox((s) => s.ops);
  const ops = useMemo(
    () => allOps.filter((o) => o.key === chatKey),
    [allOps, chatKey],
  );
  const openSplit = useSplitSheet((s) => s.openNew);
  const editSplit = useSplitSheet((s) => s.openEdit);
  const addSettlement = useAddSettlement();

  const [disputing, setDisputing] = useState<SplitCard | null>(null);
  const [pay, setPay] = useState<PayTarget | null>(null);
  const [settle, setSettle] = useState<SettleTarget | null>(null);
  const [picking, setPicking] = useState(false);

  if (isLoading && !data)
    return (
      <Shell>
        <div className="grid flex-1 place-items-center">
          <Spinner />
        </div>
      </Shell>
    );
  if (!data)
    return (
      <Shell>
        <div className="p-4">
          <ErrorState error={error ?? new Error("Chat not found")} />
        </div>
      </Shell>
    );

  const { room, balance } = data;
  const other = balance.other;

  /** My person for the other side (in a group: its owner), made on demand. */
  const myPerson = async () =>
    balance.myPersonId ?? (await ensurePerson(`u${other.id}`));

  const actions: CardActions = {
    dispute: (s) => setDisputing(s),
    withdraw: (s) => {
      enqueue({ kind: "withdraw", key: chatKey, splitId: s.id });
      toast.success("Dispute withdrawn");
    },
    resolve: (s, userId) =>
      enqueue({ kind: "resolve", key: chatKey, splitId: s.id, userId }),
    edit: (s) => editSplit(s.id),
    pay: (amount, note) =>
      other.upiId &&
      setPay({ upiId: other.upiId, name: other.name, amount, note }),
  };

  const addExpense = async () => {
    if (room.kind === "group") {
      if (room.isOwner && room.groupId) openSplit({ groupId: room.groupId });
      return;
    }
    try {
      openSplit({ personId: await myPerson() });
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const groupOwner = room.kind === "group" && room.isOwner;
  /** A payment recorded in a group chat carries the group, so its card
   * lands here; it counts in the same overall balance either way. */
  const groupId = room.kind === "group" ? room.groupId : null;

  /** Settle up. The group's owner settles with one member at a time: the
   * one given, the only one with a balance, or picked from a list. */
  const openSettle = async (member?: GroupMember) => {
    if (groupOwner) {
      const open = balance.members.filter((m) => m.net !== 0);
      const m = member ?? (open.length === 1 ? open[0] : undefined);
      if (!m) {
        setPicking(true);
        return;
      }
      setPicking(false);
      setSettle({ personId: m.personId, name: m.name, net: m.net, groupId });
      return;
    }
    try {
      setSettle({
        personId: await myPerson(),
        name: other.name,
        net: balance.net,
        groupId,
      });
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const recordPaid = async (amount: number) => {
    try {
      const personId = await myPerson();
      addSettlement.mutate({ personId, groupId, direction: "paid", amount });
      // The balance moves straight away; the server's card follows.
      patchRoom(chatKey, (d) => ({
        ...d,
        balance: { ...d.balance, net: d.balance.net + amount },
      }));
      setPay(null);
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  return (
    <Shell>
      <RoomHeader data={data} chatKey={chatKey} online={connected} />
      <BalanceBar
        balance={balance}
        isGroupOwner={groupOwner}
        onSettleMember={openSettle}
        onPay={(amount) =>
          other.upiId &&
          setPay({
            upiId: other.upiId,
            name: other.name,
            amount,
            note: room.kind === "group" ? room.title : "Settle up",
          })
        }
        onSettle={() => openSettle()}
      />
      <Timeline
        data={data}
        chatKey={chatKey}
        ops={ops}
        actions={actions}
        meId={user?.id}
      />
      <Composer
        chatKey={chatKey}
        canAdd={room.kind === "direct" || room.isOwner}
        onAddExpense={addExpense}
        onSettle={() => openSettle()}
      />

      <DisputeSheet
        split={disputing}
        onClose={() => setDisputing(null)}
        onSubmit={(reason) => {
          if (!disputing) return;
          enqueue({
            kind: "dispute",
            key: chatKey,
            splitId: disputing.id,
            reason,
          });
          setDisputing(null);
          toast.success(`Dispute sent to ${disputing.owner.name}`);
        }}
      />
      <PaySheet value={pay} onClose={() => setPay(null)} onPaid={recordPaid} />
      <SettleSheet value={settle} onClose={() => setSettle(null)} />
      <MemberPicker
        open={picking}
        members={balance.members}
        onClose={() => setPicking(false)}
        onPick={(m) => openSettle(m)}
      />
    </Shell>
  );
}

type GroupMember = RoomBalance["members"][number];

/** The group's owner picks who to settle with (same balances as the group
 * page: overall, both sides' records). */
function MemberPicker({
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
            <PersonAvatar name={m.name} id={m.personId} className="size-8" />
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

/** Full screen on phones (over the tab bar, like a messaging app); a tall
 * card inside the page on desktop. */
function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-background md:static md:z-auto md:h-[calc(100dvh-6.5rem)] md:overflow-hidden md:rounded-3xl md:border md:bg-card">
      {children}
    </div>
  );
}

function RoomHeader({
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

function Timeline({
  data,
  chatKey,
  ops,
  actions,
  meId,
}: {
  data: RoomData;
  chatKey: string;
  ops: ChatOp[];
  actions: CardActions;
  meId: number | undefined;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [atBottom, setAtBottom] = useState(true);
  const pending = useMemo(
    () =>
      ops.filter(
        (o): o is Pending =>
          o.kind === "msg" && !data.messages.some((m) => m.clientId === o.id),
      ),
    [ops, data.messages],
  );
  const items = useMemo(
    () => buildItems(data.messages, pending),
    [data.messages, pending],
  );
  // The bottom message (by date); the server reads everything shown above it,
  // including past-dated cards with newer ids (`markRead`).
  const lastId = data.messages.at(-1)?.id ?? 0;
  const canPay =
    data.balance.kind === "direct" || !data.room.isOwner
      ? !!data.balance.other.upiId
      : false;
  // Ticks on my messages: read by everyone (when read receipts are on both
  // ways), on everyone's device, or just on the server.
  const tickOf = (id: number): Tick =>
    id <= data.seen ? "seen" : id <= data.delivered ? "delivered" : "sent";

  const typers = useTypers(chatKey);
  // Stick to the bottom as messages (or the typing bubble) arrive, unless
  // reading older ones.
  const count = items.length + (typers.length ? 1 : 0);
  const prevHeight = useRef(0);
  const restoring = useRef(false);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (restoring.current) {
      el.scrollTop = el.scrollHeight - prevHeight.current;
      restoring.current = false;
    } else if (atBottom) el.scrollTop = el.scrollHeight;
  }, [count]);

  useEffect(() => {
    if (atBottom && document.visibilityState === "visible")
      markRead(chatKey, lastId);
  }, [atBottom, chatKey, lastId]);

  const older = async () => {
    const el = ref.current;
    if (!el || loadingOlder || !data.hasMore) return;
    setLoadingOlder(true);
    prevHeight.current = el.scrollHeight;
    restoring.current = true;
    try {
      await fetchOlder(chatKey);
    } catch {
      restoring.current = false;
    } finally {
      setLoadingOlder(false);
    }
  };

  const overlayFor = (s: SplitCard | null) => ({
    myDispute: s ? pendingDispute(ops, s.id) : null,
    resolving: s ? pendingResolves(ops, s.id) : new Set<number>(),
  });

  return (
    <div className="relative min-h-0 flex-1">
      <div
        ref={ref}
        className="chat-wallpaper h-full overflow-y-auto overscroll-contain px-3 py-3 md:px-5"
        onScroll={(e) => {
          const el = e.currentTarget;
          setAtBottom(el.scrollHeight - el.scrollTop - el.clientHeight < 80);
          if (el.scrollTop < 120) void older();
        }}
      >
        {data.hasMore ? (
          <div className="flex justify-center py-2">
            {loadingOlder ? (
              <Spinner />
            ) : (
              <Button variant="ghost" size="sm" onClick={older}>
                Load earlier
              </Button>
            )}
          </div>
        ) : (
          <EmptyIntro data={data} />
        )}
        <ul className="space-y-1">
          {items.map((it) => (
            <li key={it.id}>
              {it.type === "day" ? (
                <div className="sticky top-1 z-10 flex justify-center py-2">
                  <span className="rounded-full bg-card/90 px-3 py-0.5 text-[11px] font-medium text-muted-foreground shadow-sm ring-1 ring-border backdrop-blur">
                    {it.label}
                  </span>
                </div>
              ) : it.type === "pending" ? (
                <PendingBubble op={it.op} />
              ) : (
                <MessageRow
                  msg={it.msg}
                  first={it.first}
                  last={it.last}
                  group={data.room.kind === "group"}
                  tick={tickOf(it.msg.id)}
                  meId={meId}
                  actions={actions}
                  overlay={overlayFor(it.msg.split)}
                  canPay={canPay}
                  chatKey={chatKey}
                />
              )}
            </li>
          ))}
        </ul>
        {typers.length > 0 && (
          <TypingBubble
            names={
              data.room.kind === "group" ? typers.map((t) => t.name) : null
            }
          />
        )}
      </div>
      {!atBottom && (
        <Button
          size="icon"
          variant="secondary"
          className="absolute right-4 bottom-4 rounded-full shadow-lg"
          aria-label="Jump to latest"
          onClick={() =>
            ref.current?.scrollTo({
              top: ref.current.scrollHeight,
              behavior: "smooth",
            })
          }
        >
          <ArrowDown />
        </Button>
      )}
    </div>
  );
}

function EmptyIntro({ data }: { data: RoomData }) {
  const first = data.balance.other.name.split(" ")[0];
  return (
    <div className="mx-auto my-6 max-w-xs rounded-3xl border bg-card/90 p-4 text-center text-sm text-muted-foreground backdrop-blur">
      <Receipt className="mx-auto mb-2 size-6 text-primary" />
      {data.room.kind === "group"
        ? `Bills added to ${data.room.title} show up here as cards. Chat, settle up and sort out anything that looks wrong, all in one place.`
        : `Every bill you and ${first} share shows up here. Chat, pay by UPI and dispute anything that looks wrong.`}
    </div>
  );
}

function MessageRow({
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
        <MessageMenu msg={msg} chatKey={chatKey} inline />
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
          <MessageMenu msg={msg} chatKey={chatKey} inline />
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
        <MessageMenu msg={msg} chatKey={chatKey} />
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

type Tick = "sent" | "delivered" | "seen";

/** ✓ sent, ✓✓ delivered (faint), ✓✓ seen (solid, bold). */
function Ticks({ tick }: { tick: Tick }) {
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

/** Removes a message from my view only; Undo puts it back. */
function deleteForMe(chatKey: string, msg: ChatMessage) {
  patchRoom(chatKey, (d) => ({
    ...d,
    messages: d.messages.filter((m) => m.id !== msg.id),
  }));
  const hidden = hideMessage(msg.id).catch((e: Error) => {
    addMessages(chatKey, [msg]);
    toast.error(e.message);
    throw e;
  });
  toast.success("Deleted for you", {
    action: {
      label: "Undo",
      onClick: () =>
        void hidden
          .then(() => unhideMessage(msg.id))
          .then(() => addMessages(chatKey, [msg]))
          .catch(() => {}),
    },
  });
}

/** Copy, delete for me (any message, cards and deleted ones included) and,
 * on my own text, delete for everyone. `inline` sits next to a card's time
 * instead of beside a bubble. */
function MessageMenu({
  msg,
  chatKey,
  inline,
}: {
  msg: ChatMessage;
  chatKey: string;
  inline?: boolean;
}) {
  const text = msg.kind === "text" && !msg.deleted;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={cn(
          "grid place-items-center rounded-full text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 hover:bg-muted focus-visible:opacity-100 data-[state=open]:opacity-100 pointer-coarse:opacity-60",
          inline
            ? "size-5"
            : cn(
                "absolute top-1/2 size-7 -translate-y-1/2",
                msg.mine ? "-left-8" : "-right-8",
              ),
        )}
        aria-label="Message options"
      >
        <MoreHorizontal className={inline ? "size-3.5" : "size-4"} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align={msg.mine ? "end" : "start"}>
        {text && (
          <DropdownMenuItem
            onSelect={() => {
              void navigator.clipboard.writeText(msg.body).catch(() => {});
            }}
          >
            <Copy /> Copy
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onSelect={() => deleteForMe(chatKey, msg)}>
          <EyeOff /> Delete for me
        </DropdownMenuItem>
        {text && msg.mine && (
          <DropdownMenuItem
            variant="destructive"
            onSelect={() => {
              // Gone at once; the server confirms in the background.
              patchRoom(chatKey, (d) => ({
                ...d,
                messages: d.messages.map((m) =>
                  m.id === msg.id ? { ...m, deleted: true, body: "" } : m,
                ),
              }));
              deleteMessage(msg.id).catch((e: Error) => toast.error(e.message));
            }}
          >
            <Trash2 /> Delete for everyone
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function PendingBubble({ op }: { op: Pending }) {
  const failed = op.status === "failed";
  return (
    <div className="chat-in mt-1 flex flex-col items-end">
      <Bubble mine first last>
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

function Composer({
  chatKey,
  canAdd,
  onAddExpense,
  onSettle,
}: {
  chatKey: string;
  canAdd: boolean;
  onAddExpense: () => void;
  onSettle: () => void;
}) {
  const [text, setText] = useState("");
  const ref = useRef<HTMLTextAreaElement>(null);
  // Leaving the room (or switching to another) ends my typing there.
  useEffect(() => () => stopTyping(), [chatKey]);

  const send = () => {
    const body = text.trim();
    if (!body) return;
    stopTyping();
    enqueue({ kind: "msg", key: chatKey, body });
    setText("");
    ref.current?.focus();
  };

  return (
    <form
      className="pb-safe flex items-end gap-2 border-t bg-card px-2 pt-2 md:px-3"
      onSubmit={(e) => {
        e.preventDefault();
        send();
      }}
    >
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="mb-2 shrink-0 rounded-full"
            aria-label="Add a bill or payment"
          >
            <Plus />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" side="top">
          {canAdd && (
            <DropdownMenuItem onSelect={onAddExpense}>
              <Receipt /> Add a shared bill
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onSelect={onSettle}>
            <HandCoins /> Record a payment
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Textarea
        ref={ref}
        rows={1}
        value={text}
        maxLength={4000}
        placeholder="Message"
        aria-label="Message"
        className="mb-2 max-h-36 min-h-10 flex-1 resize-none rounded-3xl py-2.5 field-sizing-content"
        onChange={(e) => {
          setText(e.target.value);
          typingInput(chatKey, !!e.target.value.trim());
        }}
        onBlur={stopTyping}
        onKeyDown={(e) => {
          // Enter sends on a keyboard; Shift+Enter (and phones) add a line.
          if (
            e.key === "Enter" &&
            !e.shiftKey &&
            !e.nativeEvent.isComposing &&
            window.matchMedia("(pointer: fine)").matches
          ) {
            e.preventDefault();
            send();
          }
        }}
      />
      <Button
        type="submit"
        size="icon"
        className="mb-2 shrink-0 rounded-full"
        disabled={!text.trim()}
        aria-label="Send"
        onMouseDown={(e) => e.preventDefault() /* keep the keyboard up */}
      >
        <SendHorizonal />
      </Button>
    </form>
  );
}

function DisputeSheet({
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
