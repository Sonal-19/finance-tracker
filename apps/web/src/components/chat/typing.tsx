import { useMemo } from "react";

import { useChatLive } from "@/lib/chat/chat-sync";
import { cn } from "@/lib/utils";

/** Who is typing in a room right now, first names, in the order they
 * started. Expired ones are dropped by chat-sync's shared timer. */
export function useTypers(key: string) {
  const room = useChatLive((s) => s.typing[key]);
  return useMemo(
    () =>
      Object.entries(room ?? {}).map(([id, t]) => ({
        userId: Number(id),
        name: t.name.split(" ")[0] || "Someone",
      })),
    [room],
  );
}

/** Three bouncing dots (static under reduced motion). */
export function TypingDots({
  size = "sm",
  className,
}: {
  size?: "sm" | "md";
  className?: string;
}) {
  const dot = cn(
    "typing-dot rounded-full bg-current",
    size === "md" ? "size-2" : "size-1.5",
  );
  return (
    <span
      role="img"
      aria-label="typing"
      className={cn(
        "inline-flex items-center",
        size === "md" ? "h-3 gap-1" : "h-2.5 gap-0.75",
        className,
      )}
    >
      <span className={dot} />
      <span className={cn(dot, "[animation-delay:160ms]")} />
      <span className={cn(dot, "[animation-delay:320ms]")} />
    </span>
  );
}

/** "Riya, Aman" + dots for groups, just the dots for a direct chat. */
export function TypingLine({
  names,
  className,
}: {
  names: string[] | null;
  className?: string;
}) {
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-1.5", className)}>
      {names && names.length > 0 && (
        <span className="truncate">
          {names.length > 2
            ? `${names[0]} +${names.length - 1}`
            : names.join(", ")}
        </span>
      )}
      <TypingDots className="shrink-0" />
    </span>
  );
}

/** The incoming bubble at the bottom of the room while someone types; the
 * real message takes its place when it lands. */
export function TypingBubble({ names }: { names: string[] | null }) {
  return (
    <div className="chat-in mt-2 flex flex-col items-start">
      {names && names.length > 0 && (
        <span className="mb-0.5 px-3 text-[11px] font-medium text-primary">
          {names.join(", ")}
        </span>
      )}
      <div className="rounded-3xl bg-card px-4 py-3 text-muted-foreground shadow-sm ring-1 ring-border">
        <TypingDots size="md" />
      </div>
    </div>
  );
}
