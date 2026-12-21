import { format } from "date-fns";
import { useEffect } from "react";
import { toast } from "sonner";
import { create } from "zustand";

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
  else if (m.kind === "attachment")
    preview = meta.file?.type.startsWith("image/")
      ? "Photo"
      : `File: ${meta.file?.name ?? "attachment"}`;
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
export function copyMessages(msgs: ChatMessage[]) {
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
export function deleteForMe(chatKey: string, msgs: ChatMessage[]) {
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

/** Only my own, not yet deleted texts and files can go for everyone. */
export const canDeleteForAll = (msgs: ChatMessage[]) =>
  msgs.length > 0 &&
  msgs.every(
    (m) =>
      m.mine && (m.kind === "text" || m.kind === "attachment") && !m.deleted,
  );

export function deleteForEveryone(chatKey: string, msgs: ChatMessage[]) {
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
