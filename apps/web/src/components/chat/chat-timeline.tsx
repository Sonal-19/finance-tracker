import { format } from "date-fns";
import { ArrowDown, Receipt } from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

import { Spinner } from "@/components/common/states";
import { Button } from "@/components/ui/button";
import {
  type ChatMessage,
  fetchOlder,
  markRead,
  type RoomData,
  type SplitCard,
} from "@/lib/chat/chat-api";
import {
  type ChatOp,
  pendingDispute,
  pendingResolves,
} from "@/lib/chat/chat-sync";
import { dayLabel } from "@/lib/format";

import type { CardActions } from "./bill-actions";
import { MessageRow, PendingBubble, type Tick } from "./chat-message-row";
import { MessageGestures } from "./message-gestures";
import { TypingBubble, useTypers } from "./typing";

export type Pending = Extract<ChatOp, { kind: "msg" }>;

type Item =
  | { type: "day"; id: string; label: string }
  | { type: "msg"; id: string; msg: ChatMessage; first: boolean; last: boolean }
  | { type: "pending"; id: string; op: Pending };

const localDay = (d: string | Date) => format(new Date(d), "yyyy-MM-dd");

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

export function Timeline({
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
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the item count changes, not when the reader scrolls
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
              ) : it.msg.kind === "system" ? (
                <MessageRow
                  msg={it.msg}
                  first={it.first}
                  last={it.last}
                  group={false}
                  tick="sent"
                  meId={meId}
                  actions={actions}
                  overlay={overlayFor(null)}
                  canPay={canPay}
                  chatKey={chatKey}
                />
              ) : (
                <MessageGestures msg={it.msg}>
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
                </MessageGestures>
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
