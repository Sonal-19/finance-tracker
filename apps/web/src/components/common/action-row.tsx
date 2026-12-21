import type { LucideIcon } from "lucide-react";
import { useRef } from "react";
import { create } from "zustand";

import { ResponsiveSheet } from "@/components/common/responsive-sheet";
import { useLongPress } from "@/hooks/use-long-press";
import { useUserConfig } from "@/hooks/use-user-config";
import { haptic } from "@/lib/haptics";
import { cn } from "@/lib/utils";

export type RowAction = {
  label: string;
  icon: LucideIcon;
  onSelect: () => void;
  tone?: "default" | "primary" | "destructive";
  /** Also shown when the row is swiped (keep it to two or three). */
  swipe?: boolean;
};

type MenuState = {
  open: boolean;
  title: string;
  description?: string;
  actions: RowAction[];
};

const useRowMenu = create<MenuState>(() => ({
  open: false,
  title: "",
  actions: [],
}));

function runAction(a: RowAction) {
  haptic(a.tone === "destructive" ? "warning" : "selection");
  useRowMenu.setState({ open: false });
  a.onSelect();
}

/** The long-press / right-click action sheet, rendered once in the root. */
export function RowMenuHost() {
  const s = useRowMenu();
  return (
    <ResponsiveSheet
      open={s.open}
      onOpenChange={(open) => useRowMenu.setState({ open })}
      title={s.title}
      description={s.description}
    >
      <div className="-mx-1 flex flex-col">
        {s.actions.map((a) => (
          <button
            key={a.label}
            type="button"
            onClick={() => runAction(a)}
            className={cn(
              "flex items-center gap-3 rounded-xl px-3 py-3 text-left text-base font-medium hover:bg-muted active:bg-muted",
              a.tone === "destructive" && "text-destructive",
            )}
          >
            <a.icon className="size-5 shrink-0" />
            {a.label}
          </button>
        ))}
      </div>
    </ResponsiveSheet>
  );
}

/** The one row swiped open right now; opening another closes it. */
let openRow: HTMLElement | null = null;

function closeRow(el: HTMLElement | null) {
  el?.scrollTo({ left: 0 });
}

function onOutsidePointer(e: PointerEvent) {
  if (openRow && !openRow.contains(e.target as Node)) {
    closeRow(openRow);
    openRow = null;
  }
}

const SWIPE_TONE = {
  default: "bg-muted-foreground text-background",
  primary: "bg-primary text-primary-foreground",
  destructive: "bg-destructive text-white",
} as const;

/**
 * A list row with actions: swipe it left on a touch screen to show the
 * `swipe` ones, or long press / right-click / ContextMenu key for all of
 * them in a sheet. A tap still does whatever the row's own button does.
 * Swiping only reveals buttons, it never acts by itself.
 */
export function ActionRow({
  title,
  description,
  actions,
  children,
  className,
}: {
  /** Names the row in the sheet and in the action buttons' labels. */
  title: string;
  description?: string;
  actions: RowAction[];
  children: React.ReactNode;
  className?: string;
}) {
  const rowRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const pastHalf = useRef(false);
  const swipeOn = useUserConfig().data?.GESTURES?.SWIPE !== "off";
  const swipeActions = actions.filter((a) => a.swipe);
  const press = useLongPress(() => {
    closeRow(rowRef.current);
    useRowMenu.setState({ open: true, title, description, actions });
  });

  const run = (a: RowAction) => {
    closeRow(rowRef.current);
    runAction(a);
  };

  const onScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    const open = el.scrollLeft > 8;
    if (open && openRow !== el) {
      closeRow(openRow);
      openRow = el;
      document.addEventListener("pointerdown", onOutsidePointer, true);
    } else if (!open && openRow === el) {
      openRow = null;
      document.removeEventListener("pointerdown", onOutsidePointer, true);
    }
    // A tick as the actions pass the point where they'll snap open.
    const half = (panelRef.current?.offsetWidth ?? 0) / 2;
    const past = half > 0 && el.scrollLeft > half;
    if (past !== pastHalf.current) {
      pastHalf.current = past;
      if (past) haptic("selection");
    }
  };

  return (
    <div
      ref={rowRef}
      className={cn("swipe-row", className)}
      data-swipe={swipeOn && swipeActions.length ? "on" : "off"}
      onScroll={onScroll}
    >
      <div
        className="swipe-row-content select-none [-webkit-touch-callout:none]"
        // A row with nothing to do (e.g. a payment the other side
        // recorded) doesn't long press at all: no buzz, no empty sheet.
        {...(actions.length ? press : null)}
        onClickCapture={(e) => {
          // A tap on a row that is swiped open just closes it.
          const row = rowRef.current;
          if (row && row.scrollLeft > 4) {
            e.preventDefault();
            e.stopPropagation();
            closeRow(row);
            return;
          }
          press.onClickCapture(e);
        }}
      >
        {children}
      </div>
      {swipeOn && swipeActions.length > 0 && (
        <div
          ref={panelRef}
          className="swipe-row-panel"
          role="group"
          aria-label={`${title} actions`}
        >
          {swipeActions.map((a) => (
            <button
              key={a.label}
              type="button"
              tabIndex={-1}
              aria-label={`${a.label} ${title}`}
              onClick={() => run(a)}
              className={cn(
                "flex w-18 flex-col items-center justify-center gap-1 text-[11px] font-semibold active:opacity-80",
                SWIPE_TONE[a.tone ?? "default"],
              )}
            >
              <a.icon className="size-5" />
              {a.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
