import { format } from "date-fns";
import {
  ChevronDown,
  Copy,
  CornerUpLeft,
  EyeOff,
  ListChecks,
  Reply,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { create } from "zustand";
import { ResponsiveSheet } from "@/components/common/responsive-sheet";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useLongPress } from "@/hooks/use-long-press";
import { useUserConfig } from "@/hooks/use-user-config";
import { queryClient as qc } from "@/integrations/tanstack-query/root-provider";
import {
  addMessages,
  type ChatMessage,
  type ChatQuote,
  deleteMessage,
  fetchOlder,
  hideMessage,
  patchRoom,
  type RoomData,
  roomKey,
  unhideMessage,
} from "@/lib/chat/chat-api";
import { formatAmount } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { cn } from "@/lib/utils";

// Message gestures for a chat room, WhatsApp style, all plain DOM:
//  - swipe a bubble right (touch) to reply to it;
//  - long press / right-click selects it and starts selection mode, where a
//    tap adds or removes messages and the header turns into an action bar
//    (reply, copy, delete);
//  - on a mouse, a chevron on hover opens the same actions as a menu.
// The room's reply and selection live in small stores so a row re-renders
// only when its own state changes.

/* ------------------------------ state ------------------------------ */

type ChatUi = {
  key: string | null;
  /** Selected message ids; non-empty = selection mode. */
  selected: Set<number>;
  reply: ChatQuote | null;
};

export const useChatUi = create<ChatUi>(() => ({
  key: null,
  selected: new Set(),
  reply: null,
}));

/** A room opened: nothing selected, no reply carried over from another. */
export function useChatUiRoom(chatKey: string) {
  useEffect(() => {
    useChatUi.setState({ key: chatKey, selected: new Set(), reply: null });
    return () =>
      useChatUi.setState({ key: null, selected: new Set(), reply: null });
  }, [chatKey]);
}

export function toggleSelect(id: number) {
  useChatUi.setState((s) => {
    const selected = new Set(s.selected);
    if (selected.has(id)) selected.delete(id);
    else selected.add(id);
    return { selected };
  });
}

export const clearSelection = () => useChatUi.setState({ selected: new Set() });

export function startReply(msg: ChatMessage) {
  useChatUi.setState({ reply: quoteOf(msg), selected: new Set() });
}
export const cancelReply = () => useChatUi.setState({ reply: null });

/** What a reply shows of the message it answers (the server says the same
 * once it is sent, see `previewOf`). */
export function quoteOf(m: ChatMessage): ChatQuote {
  const meta = m.meta;
  let preview = m.body;
  if (m.deleted) preview = "Message deleted";
  else if (m.kind === "split")
    preview = `“${meta.description}” · ${formatAmount(meta.total)}`;
  else if (m.kind === "settlement")
    preview = `${meta.from?.name} paid ${meta.to?.name} ${formatAmount(meta.amount)}`;
  else if (m.kind === "dispute") preview = `Dispute on “${meta.description}”`;
  return {
    id: m.id,
    kind: m.kind,
    mine: m.mine,
    senderName: m.sender?.name ?? null,
    preview: preview.slice(0, 200),
  };
}

export function quoteAuthor(q: ChatQuote) {
  if (q.mine) return "You";
  if (q.senderName) return q.senderName;
  return q.kind === "split"
    ? "Bill"
    : q.kind === "settlement"
      ? "Payment"
      : "Note";
}

/* ----------------------------- actions ----------------------------- */

/** Copies one message as it is, several WhatsApp style:
 * `[02/12/26, 9:41 PM] Name: text`, oldest first. */
function copyMessages(msgs: ChatMessage[]) {
  const texts = msgs.filter((m) => !m.deleted && m.body);
  if (!texts.length) return;
  const out =
    texts.length === 1
      ? texts[0]!.body
      : texts
          .map(
            (m) =>
              `[${format(new Date(m.createdAt), "dd/MM/yy, h:mm a")}] ${m.mine ? "You" : (m.sender?.name ?? "")}: ${m.body}`,
          )
          .join("\n");
  navigator.clipboard.writeText(out).then(
    () =>
      toast.success(
        texts.length === 1 ? "Copied" : `${texts.length} messages copied`,
      ),
    () => toast.error("Couldn't copy"),
  );
}

/** Removes messages from my view only; Undo puts them back. */
function deleteForMe(chatKey: string, msgs: ChatMessage[]) {
  const ids = new Set(msgs.map((m) => m.id));
  patchRoom(chatKey, (d) => ({
    ...d,
    messages: d.messages.filter((m) => !ids.has(m.id)),
  }));
  const hidden = Promise.all(msgs.map((m) => hideMessage(m.id))).catch(
    (e: Error) => {
      addMessages(chatKey, msgs);
      toast.error(e.message);
      throw e;
    },
  );
  toast.success(
    msgs.length === 1 ? "Deleted for you" : `${msgs.length} deleted for you`,
    {
      action: {
        label: "Undo",
        onClick: () =>
          void hidden
            .then(() => Promise.all(msgs.map((m) => unhideMessage(m.id))))
            .then(() => addMessages(chatKey, msgs))
            .catch(() => {}),
      },
    },
  );
}

/** Only my own, not yet deleted text messages can go for everyone. */
const canDeleteForAll = (msgs: ChatMessage[]) =>
  msgs.length > 0 &&
  msgs.every((m) => m.mine && m.kind === "text" && !m.deleted);

function deleteForEveryone(chatKey: string, msgs: ChatMessage[]) {
  const ids = new Set(msgs.map((m) => m.id));
  // Gone at once; the server confirms in the background.
  patchRoom(chatKey, (d) => ({
    ...d,
    messages: d.messages.map((m) =>
      ids.has(m.id) ? { ...m, deleted: true, body: "" } : m,
    ),
  }));
  Promise.all(msgs.map((m) => deleteMessage(m.id))).catch((e: Error) => {
    toast.error(e.message);
    void qc.invalidateQueries({ queryKey: roomKey(chatKey) });
  });
}

/** Scrolls to a message (loading older pages if needed) and flashes it. */
export async function jumpToMessage(chatKey: string, id: number) {
  const find = () => document.querySelector<HTMLElement>(`[data-mid="${id}"]`);
  let el = find();
  for (let i = 0; !el && i < 10; i++) {
    const d = qc.getQueryData<RoomData>(roomKey(chatKey));
    if (!d?.hasMore) break;
    await fetchOlder(chatKey).catch(() => {});
    await new Promise((r) => setTimeout(r, 60));
    el = find();
  }
  if (!el) {
    toast("That message isn't available any more");
    return;
  }
  el.scrollIntoView({ block: "center", behavior: "smooth" });
  el.classList.remove("chat-flash");
  void el.offsetWidth; // restart the animation
  el.classList.add("chat-flash");
  window.setTimeout(() => el.classList.remove("chat-flash"), 1400);
}

/* --------------------------- swipe to reply --------------------------- */

/** How far a bubble must travel (px) to reply when let go. */
const REPLY_AT = 64;
const MAX_PULL = 96;
/** Movement before the gesture is decided as a swipe or a scroll. */
const SLOP = 10;

/**
 * Swipe right to reply, on touch screens. The row has `touch-action:
 * pan-y`, so vertical moves still scroll natively and only a mostly
 * horizontal drag is ours. The bubble follows the finger (transform only,
 * no re-renders), a reply arrow fades in, a tick says "let go to reply",
 * and it springs back either way.
 */
function useSwipeReply(onReply: () => void, enabled: boolean) {
  const content = useRef<HTMLDivElement>(null);
  const icon = useRef<HTMLSpanElement>(null);
  const drag = useRef<{
    x: number;
    y: number;
    id: number;
    on: boolean;
    past: boolean;
  } | null>(null);
  const swiped = useRef(false);

  const paint = (dx: number, settle: boolean) => {
    const c = content.current;
    const i = icon.current;
    if (c) {
      c.style.transition = settle
        ? "transform 260ms var(--ease-spring, cubic-bezier(.2,.9,.3,1.2))"
        : "none";
      c.style.transform = dx ? `translate3d(${dx}px,0,0)` : "";
    }
    if (i) {
      const p = Math.min(dx / REPLY_AT, 1);
      i.style.transition = settle ? "opacity 200ms, transform 200ms" : "none";
      i.style.opacity = String(p);
      i.style.transform = `translateY(-50%) scale(${0.5 + 0.5 * p})`;
    }
  };

  const end = () => {
    const d = drag.current;
    drag.current = null;
    if (!d?.on) return;
    swiped.current = true;
    paint(0, true);
    if (d.past) onReply();
  };

  return {
    content,
    icon,
    handlers: {
      onPointerDown: (e: React.PointerEvent) => {
        swiped.current = false;
        if (!enabled || e.pointerType === "mouse" || !e.isPrimary) return;
        drag.current = {
          x: e.clientX,
          y: e.clientY,
          id: e.pointerId,
          on: false,
          past: false,
        };
      },
      onPointerMove: (e: React.PointerEvent) => {
        const d = drag.current;
        if (!d || e.pointerId !== d.id) return;
        const dx = e.clientX - d.x;
        const dy = e.clientY - d.y;
        if (!d.on) {
          if (Math.abs(dy) > SLOP || dx < -SLOP) {
            drag.current = null; // a scroll, or the wrong way
            return;
          }
          if (dx <= SLOP || dx < Math.abs(dy) * 1.5) return;
          d.on = true;
          try {
            // Keeps the drag ours if the finger wanders off the row.
            (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          } catch {}
        }
        const pull = Math.max(0, dx - SLOP);
        // Follows the finger up to the reply point, then resists.
        const x = Math.min(
          pull < REPLY_AT ? pull : REPLY_AT + (pull - REPLY_AT) * 0.3,
          MAX_PULL,
        );
        paint(x, false);
        const past = x >= REPLY_AT;
        if (past !== d.past) {
          d.past = past;
          if (past) haptic("selection");
        }
      },
      onPointerUp: end,
      onPointerCancel: end,
    },
    /** The click that ends a swipe does nothing else. */
    swallowClick: (e: React.MouseEvent) => {
      if (!swiped.current) return false;
      swiped.current = false;
      e.preventDefault();
      e.stopPropagation();
      return true;
    },
  };
}

/* ------------------------------ the row ------------------------------ */

/**
 * Wraps one message (bubble or card) with the gestures: swipe to reply,
 * long press / right-click to select, tap to toggle while selecting. The
 * full-width tint shows it is selected.
 */
export function MessageGestures({
  msg,
  children,
}: {
  msg: ChatMessage;
  children: React.ReactNode;
}) {
  const selecting = useChatUi((s) => s.selected.size > 0);
  const selected = useChatUi((s) => s.selected.has(msg.id));
  const swipeOn = useUserConfig().data?.GESTURES?.SWIPE !== "off";
  const press = useLongPress(() => toggleSelect(msg.id));
  const swipe = useSwipeReply(
    () => startReply(msg),
    swipeOn && !selecting && !msg.deleted,
  );

  return (
    <div
      data-mid={msg.id}
      aria-selected={selecting ? selected : undefined}
      className={cn(
        "relative -mx-3 touch-pan-y px-3 transition-colors md:-mx-5 md:px-5 pointer-coarse:select-none pointer-coarse:[-webkit-touch-callout:none]",
        selecting && "cursor-pointer",
        selected && "bg-primary/15",
      )}
      onPointerDown={(e) => {
        press.onPointerDown(e);
        swipe.handlers.onPointerDown(e);
      }}
      onPointerMove={(e) => {
        press.onPointerMove(e);
        swipe.handlers.onPointerMove(e);
      }}
      onPointerUp={() => {
        press.onPointerUp();
        swipe.handlers.onPointerUp();
      }}
      onPointerCancel={() => {
        press.onPointerCancel();
        swipe.handlers.onPointerCancel();
      }}
      onPointerLeave={press.onPointerLeave}
      onContextMenu={press.onContextMenu}
      onKeyDown={press.onKeyDown}
      onClickCapture={(e) => {
        if (swipe.swallowClick(e)) return;
        if (selecting) {
          // While selecting, a tap only toggles (card buttons don't act).
          e.preventDefault();
          e.stopPropagation();
          haptic("selection");
          toggleSelect(msg.id);
          return;
        }
        press.onClickCapture(e);
      }}
    >
      <span
        ref={swipe.icon}
        aria-hidden
        className="pointer-events-none absolute top-1/2 left-3 grid size-8 -translate-y-1/2 place-items-center rounded-full bg-card text-muted-foreground opacity-0 shadow-sm ring-1 ring-border"
      >
        <Reply className="size-4" />
      </span>
      <div ref={swipe.content} className="will-change-transform">
        {children}
      </div>
    </div>
  );
}

/* -------------------------- quote & preview -------------------------- */

/** The quoted original inside a reply bubble; a tap jumps to it. */
export function QuoteBlock({
  quote,
  chatKey,
  onMine,
}: {
  quote: ChatQuote;
  chatKey?: string;
  /** Sits in my (filled) bubble. */
  onMine: boolean;
}) {
  return (
    <button
      type="button"
      disabled={!chatKey}
      onClick={(e) => {
        e.stopPropagation();
        if (chatKey) void jumpToMessage(chatKey, quote.id);
      }}
      className={cn(
        "mb-1 block w-full min-w-32 overflow-hidden rounded-xl border-l-4 px-2.5 py-1.5 text-left text-[13px] leading-snug",
        onMine
          ? "border-primary-foreground/70 bg-black/15"
          : "border-primary bg-muted",
      )}
    >
      <span
        className={cn(
          "block truncate text-xs font-semibold",
          onMine ? "text-primary-foreground" : "text-primary",
        )}
      >
        {quoteAuthor(quote)}
      </span>
      <span className="line-clamp-2 whitespace-pre-wrap opacity-80">
        {quote.preview}
      </span>
    </button>
  );
}

/** Above the composer while replying. */
export function ReplyPreview() {
  const reply = useChatUi((s) => s.reply);
  if (!reply) return null;
  return (
    <div className="chat-in flex items-center gap-2 px-1 pb-1">
      <CornerUpLeft className="size-4 shrink-0 text-primary" />
      <div className="min-w-0 flex-1 rounded-xl border-l-4 border-primary bg-muted px-2.5 py-1.5 text-[13px]">
        <span className="block truncate text-xs font-semibold text-primary">
          Replying to {quoteAuthor(reply)}
        </span>
        <span className="line-clamp-1 text-muted-foreground">
          {reply.preview}
        </span>
      </div>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="shrink-0 rounded-full"
        aria-label="Cancel reply"
        onClick={cancelReply}
      >
        <X />
      </Button>
    </div>
  );
}

/* --------------------------- selection bar --------------------------- */

/** Replaces the room header while messages are selected. */
export function SelectionBar({
  data,
  chatKey,
}: {
  data: RoomData;
  chatKey: string;
}) {
  const ids = useChatUi((s) => s.selected);
  const [deleting, setDeleting] = useState<ChatMessage[] | null>(null);
  const msgs = data.messages.filter((m) => ids.has(m.id));
  const one = msgs.length === 1 ? msgs[0]! : null;
  const hasText = msgs.some((m) => m.kind === "text" && !m.deleted);

  // Esc leaves selection mode; messages that went away drop out of it.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && clearSelection();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  useEffect(() => {
    if (ids.size && msgs.length !== ids.size)
      useChatUi.setState({ selected: new Set(msgs.map((m) => m.id)) });
  }, [ids, msgs]);

  return (
    <header className="pt-safe glass-bar flex items-center gap-1 border-b bg-card px-2 py-2 md:px-3">
      <Button
        variant="ghost"
        size="icon"
        aria-label="Cancel selection"
        onClick={clearSelection}
      >
        <X />
      </Button>
      <h1 className="min-w-0 flex-1 truncate pl-1 text-lg font-semibold tabular">
        {msgs.length}
        <span className="sr-only"> selected</span>
      </h1>
      {one && !one.deleted && (
        <Button
          variant="ghost"
          size="icon"
          aria-label="Reply"
          onClick={() => startReply(one)}
        >
          <Reply />
        </Button>
      )}
      {hasText && (
        <Button
          variant="ghost"
          size="icon"
          aria-label="Copy"
          onClick={() => {
            copyMessages(msgs);
            clearSelection();
          }}
        >
          <Copy />
        </Button>
      )}
      <Button
        variant="ghost"
        size="icon"
        aria-label="Delete"
        onClick={() => setDeleting(msgs)}
      >
        <Trash2 />
      </Button>
      <DeleteSheet
        chatKey={chatKey}
        msgs={deleting}
        onClose={() => setDeleting(null)}
      />
    </header>
  );
}

/** Delete for me (anything), and for everyone when every one is my own text. */
function DeleteSheet({
  chatKey,
  msgs,
  onClose,
}: {
  chatKey: string;
  msgs: ChatMessage[] | null;
  onClose: () => void;
}) {
  const n = msgs?.length ?? 0;
  const done = () => {
    onClose();
    clearSelection();
  };
  return (
    <ResponsiveSheet
      open={!!msgs}
      onOpenChange={(o) => !o && onClose()}
      title={n === 1 ? "Delete message?" : `Delete ${n} messages?`}
      description={
        msgs?.some((m) => m.kind !== "text")
          ? "Hiding a bill or payment card never changes any balance."
          : undefined
      }
    >
      <div className="-mx-1 flex flex-col">
        {msgs && canDeleteForAll(msgs) && (
          <SheetAction
            icon={Trash2}
            destructive
            onClick={() => {
              haptic("warning");
              deleteForEveryone(chatKey, msgs);
              done();
            }}
          >
            Delete for everyone
          </SheetAction>
        )}
        <SheetAction
          icon={EyeOff}
          onClick={() => {
            if (msgs) deleteForMe(chatKey, msgs);
            done();
          }}
        >
          Delete for me
        </SheetAction>
      </div>
    </ResponsiveSheet>
  );
}

function SheetAction({
  icon: Icon,
  destructive,
  onClick,
  children,
}: {
  icon: typeof Trash2;
  destructive?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex items-center gap-3 rounded-xl px-3 py-3 text-left text-base font-medium hover:bg-muted active:bg-muted",
        destructive && "text-destructive",
      )}
    >
      <Icon className="size-5 shrink-0" />
      {children}
    </button>
  );
}

/* ---------------------------- mouse menu ---------------------------- */

/**
 * On a mouse: a chevron that shows on hover opens the message's actions.
 * Touch screens never see it (swipe / long press instead). `inline` sits
 * next to a card's time; otherwise it floats in the bubble's corner.
 */
export function HoverMenu({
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
          "hidden place-items-center rounded-full opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100 pointer-fine:grid",
          inline
            ? "size-5 text-muted-foreground hover:bg-muted"
            : cn(
                "absolute top-1 right-1 size-6",
                msg.mine
                  ? "bg-primary text-primary-foreground"
                  : "bg-card text-muted-foreground",
              ),
        )}
        aria-label="Message options"
      >
        <ChevronDown className="size-4" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align={msg.mine ? "end" : "start"}>
        {!msg.deleted && (
          <DropdownMenuItem onSelect={() => startReply(msg)}>
            <Reply /> Reply
          </DropdownMenuItem>
        )}
        {text && (
          <DropdownMenuItem onSelect={() => copyMessages([msg])}>
            <Copy /> Copy
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onSelect={() => toggleSelect(msg.id)}>
          <ListChecks /> Select
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => deleteForMe(chatKey, [msg])}>
          <EyeOff /> Delete for me
        </DropdownMenuItem>
        {canDeleteForAll([msg]) && (
          <DropdownMenuItem
            variant="destructive"
            onSelect={() => deleteForEveryone(chatKey, [msg])}
          >
            <Trash2 /> Delete for everyone
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
