import { Reply } from "lucide-react";
import { useRef } from "react";

import { useLongPress } from "@/hooks/use-long-press";
import { useUserConfig } from "@/hooks/use-user-config";
import type { ChatMessage } from "@/lib/chat/chat-api";
import { haptic } from "@/lib/haptics";
import { cn } from "@/lib/utils";

import { startReply, toggleSelect, useChatUi } from "./message-actions";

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
          } catch {
            // The pointer is already gone; the drag still works without it.
          }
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
