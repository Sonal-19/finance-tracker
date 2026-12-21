import { EyeOff, Trash2 } from "lucide-react";

import { ResponsiveSheet } from "@/components/common/responsive-sheet";
import type { ChatMessage } from "@/lib/chat/chat-api";
import { haptic } from "@/lib/haptics";
import { cn } from "@/lib/utils";

import {
  canDeleteForAll,
  clearSelection,
  deleteForEveryone,
  deleteForMe,
} from "./message-actions";

/** Delete for me (anything), and for everyone when every one is my own text. */
export function DeleteSheet({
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
        msgs?.some((m) => m.kind !== "text" && m.kind !== "attachment")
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
