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
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { ChatMessage, ChatQuote, RoomData } from "@/lib/chat/chat-api";
import { cn } from "@/lib/utils";

import { DeleteSheet } from "./delete-sheet";
import {
  cancelReply,
  canDeleteForAll,
  clearSelection,
  copyMessages,
  deleteForEveryone,
  deleteForMe,
  jumpToMessage,
  quoteAuthor,
  startReply,
  toggleSelect,
  useChatUi,
} from "./message-actions";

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
