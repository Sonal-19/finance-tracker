import { HandCoins, Plus, Receipt, SendHorizonal } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Textarea } from "@/components/ui/textarea";
import { enqueue, stopTyping, typingInput } from "@/lib/chat/chat-sync";

import { cancelReply, useChatUi } from "./message-actions";
import { ReplyPreview } from "./message-bars";

export function Composer({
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
  const reply = useChatUi((s) => s.reply);
  // Leaving the room (or switching to another) ends my typing there.
  useEffect(() => () => stopTyping(), [chatKey]);
  // Picking a message to reply to puts the cursor here, like WhatsApp.
  useEffect(() => {
    if (reply) ref.current?.focus();
  }, [reply]);

  const send = () => {
    const body = text.trim();
    if (!body) return;
    stopTyping();
    enqueue({ kind: "msg", key: chatKey, body, reply: reply ?? undefined });
    cancelReply();
    setText("");
    ref.current?.focus();
  };

  return (
    <form
      className="pb-safe border-t bg-card px-2 pt-2 md:px-3"
      onSubmit={(e) => {
        e.preventDefault();
        send();
      }}
    >
      <ReplyPreview />
      <div className="flex items-end gap-2">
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
            if (e.key === "Escape" && reply) {
              e.preventDefault();
              cancelReply();
              return;
            }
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
      </div>
    </form>
  );
}
