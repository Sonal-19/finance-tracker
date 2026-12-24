import { Link } from "@tanstack/react-router";
import {
  ArrowLeftRight,
  LayoutDashboard,
  Menu,
  PieChart,
  Plus,
} from "lucide-react";
import * as React from "react";

import { haptic } from "@/lib/haptics";
import { cn } from "@/lib/utils";

import type { AppShellState } from "./use-app-shell";

const TABS = [
  { to: "/dashboard", label: "Home", icon: LayoutDashboard },
  { to: "/transactions", label: "History", icon: ArrowLeftRight },
  null,
  { to: "/reports", label: "Reports", icon: PieChart },
  { to: "/more", label: "More", icon: Menu },
] as const;

const MORE_PATHS = [
  "/more",
  "/accounts",
  "/books",
  "/events",
  "/split",
  "/chat",
  "/budgets",
  "/goals",
  "/recurring",
  "/categories",
  "/settings",
  "/reminders",
];

export function TabBar({
  openNew,
  pathname,
}: Pick<AppShellState, "openNew" | "pathname">) {
  return (
    <nav className="glass-bar pb-safe fixed inset-x-0 bottom-0 z-40 border-t bg-card/95 backdrop-blur-lg md:hidden">
      <div className="grid h-16 grid-cols-5 items-center">
        {TABS.map((tab) => {
          if (!tab)
            return (
              <div key="fab" className="grid place-items-center">
                <button
                  type="button"
                  onClick={() => {
                    haptic("light");
                    openNew();
                  }}
                  aria-label="Add transaction"
                  className="glass-button -mt-7 grid size-14 place-items-center rounded-full bg-primary text-primary-foreground shadow-lg shadow-primary/30 ring-4 ring-background transition-transform active:scale-90"
                >
                  <Plus className="size-7" />
                </button>
              </div>
            );
          const to = tab.to;
          const active =
            to === "/more"
              ? MORE_PATHS.some((p) => pathname.startsWith(p))
              : pathname.startsWith(to);
          return (
            <Link
              key={tab.to}
              to={to}
              onClick={() => !active && haptic("selection")}
              className={cn(
                "glass-press flex h-full flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-muted-foreground transition-colors",
                active && "text-primary",
              )}
            >
              <tab.icon
                className={cn(
                  "size-5.5 transition-transform",
                  active && "scale-110",
                )}
              />
              {tab.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
