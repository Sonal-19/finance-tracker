import { Link, type LinkProps } from "@tanstack/react-router";
import { X } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * The one floating bubble slot (bottom-right, above the phone tab bar). An
 * icon with an optional count badge and a small × to dismiss it. Whatever
 * the shell's `ChatFabHost` puts here today (unread chats) shares the spot
 * with what comes next (the AI agent), so keep it generic: no chat logic.
 */
export function FloatBubble({
  icon,
  count,
  label,
  link,
  onClick,
  onDismiss,
  className,
}: {
  icon: ReactNode;
  /** Badge number; hidden when 0 or missing. */
  count?: number;
  /** Accessible name (the bubble shows no text). */
  label: string;
  link?: LinkProps;
  onClick?: () => void;
  onDismiss?: () => void;
  className?: string;
}) {
  const badge = count ? (count > 99 ? "99+" : String(count)) : null;
  const body = (
    <>
      {icon}
      {badge && (
        // Keyed on the number so it pops again when the count changes.
        <span
          key={badge}
          aria-hidden
          className="badge-pop absolute -top-1 -right-1 grid h-5 min-w-5 place-items-center rounded-full bg-destructive px-1 text-[0.6875rem] leading-none font-semibold text-destructive-foreground tabular-nums ring-2 ring-background"
        >
          {badge}
        </span>
      )}
    </>
  );
  const btn =
    "glass-button relative grid size-12 place-items-center rounded-full bg-primary text-primary-foreground shadow-lg shadow-primary/30 transition-transform outline-none hover:scale-105 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background active:scale-95";

  return (
    <div
      className={cn(
        "chat-pop group fixed right-4 bottom-[calc(6.25rem+env(safe-area-inset-bottom))] z-40 md:right-6 md:bottom-6",
        className,
      )}
    >
      {link ? (
        <Link {...link} className={btn} aria-label={label} title={label}>
          {body}
        </Link>
      ) : (
        <button
          type="button"
          onClick={onClick}
          className={btn}
          aria-label={label}
          title={label}
        >
          {body}
        </button>
      )}
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss"
          className="absolute -top-1.5 -left-1.5 grid size-5 place-items-center rounded-full border bg-card text-muted-foreground shadow-sm transition-opacity outline-none group-focus-within:opacity-100 group-hover:opacity-100 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring md:opacity-0 [@media(hover:none)]:opacity-100"
        >
          <X className="size-3" />
        </button>
      )}
    </div>
  );
}
