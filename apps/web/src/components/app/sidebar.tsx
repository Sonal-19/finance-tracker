import { Link } from "@tanstack/react-router";
import {
  Keyboard,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
} from "lucide-react";
import * as React from "react";

import { MeAvatar } from "@/components/avatar/me-avatar";
import { Logo } from "@/components/common/logo";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { AppUser } from "@/stores/auth-store";

import { InstallButton } from "./install-app";
import { ShortcutKeys } from "./shortcuts";
import { SyncStatus } from "./sync-status";
import type { AppShellState } from "./use-app-shell";

export function Sidebar({
  collapsed,
  toggleSidebar,
  withKeys,
  keys,
  openNew,
  nav,
  pathname,
  setShortcutsOpen,
  signOut,
  user,
}: Pick<
  AppShellState,
  | "collapsed"
  | "toggleSidebar"
  | "withKeys"
  | "keys"
  | "openNew"
  | "nav"
  | "pathname"
  | "setShortcutsOpen"
  | "signOut"
> &
  Pick<
    {
      user: AppUser;
      children: React.ReactNode;
    },
    "user"
  >) {
  return (
    <aside
      className="sticky top-0 hidden h-dvh flex-col overflow-hidden border-r bg-card md:flex"
      data-collapsed={collapsed || undefined}
    >
      <div
        className={cn(
          "flex items-center gap-2 py-5",
          collapsed ? "flex-col px-2" : "justify-between px-5",
        )}
      >
        <Link to="/dashboard" aria-label="Dashboard">
          {collapsed ? (
            <Logo withText={false} iconClassName="size-8" />
          ) : (
            <Logo />
          )}
        </Link>
        <Button
          variant="ghost"
          size="icon"
          className="size-8 text-muted-foreground"
          onClick={toggleSidebar}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          title={withKeys(
            `${collapsed ? "Expand" : "Collapse"} sidebar`,
            keys.toggleSidebar,
          )}
        >
          {collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
        </Button>
      </div>
      <div className={collapsed ? "px-2" : "px-3"}>
        <Button
          className="w-full"
          size={collapsed ? "icon" : "default"}
          onClick={() => openNew()}
          aria-label="Add transaction"
          title={withKeys("Add transaction", keys.addExpense)}
        >
          <Plus />
          {!collapsed && (
            <>
              <span className="flex-1 text-left">Add transaction</span>
              {keys.addExpense && (
                <ShortcutKeys
                  binding={keys.addExpense}
                  className="opacity-80 [&_kbd]:border-primary-foreground/30 [&_kbd]:bg-primary-foreground/15 [&_kbd]:text-primary-foreground"
                />
              )}
            </>
          )}
        </Button>
      </div>
      <nav
        className={cn(
          "mt-4 flex-1 space-y-0.5 overflow-y-auto",
          collapsed ? "px-2" : "px-3",
        )}
      >
        {nav.map((n) => {
          const active = pathname.startsWith(n.to);
          const binding = n.shortcut ? keys[n.shortcut] : "";
          return (
            <Link
              key={n.to}
              to={n.to}
              title={
                collapsed || binding ? withKeys(n.label, binding) : undefined
              }
              aria-label={collapsed ? n.label : undefined}
              aria-keyshortcuts={binding || undefined}
              className={cn(
                "group flex items-center gap-3 rounded-lg py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
                collapsed ? "justify-center px-0" : "px-3",
                active && "bg-accent text-accent-foreground hover:bg-accent",
              )}
            >
              <n.icon className="size-4.5 shrink-0" />
              {!collapsed && (
                <>
                  <span className="min-w-0 flex-1 truncate">{n.label}</span>
                  {binding && (
                    <ShortcutKeys
                      binding={binding}
                      compact
                      className="hidden shrink-0 opacity-60 transition-opacity group-hover:opacity-100 lg:inline-flex"
                    />
                  )}
                </>
              )}
            </Link>
          );
        })}
      </nav>
      <div
        className={cn(
          "space-y-1 border-t",
          collapsed ? "flex flex-col items-center p-2" : "p-3",
        )}
      >
        <SyncStatus compact={collapsed} />
        <div className={cn("flex gap-1", collapsed ? "flex-col" : "pt-1")}>
          <InstallButton
            compact={collapsed}
            className={collapsed ? "" : "flex-1"}
          />
          <Button
            variant="ghost"
            size="icon"
            className="size-9 shrink-0 text-muted-foreground"
            onClick={() => setShortcutsOpen(true)}
            aria-label="Keyboard shortcuts"
            title={withKeys("Keyboard shortcuts", keys.showShortcuts)}
          >
            <Keyboard />
          </Button>
        </div>
      </div>
      <div
        className={cn(
          "flex items-center gap-3 border-t",
          collapsed ? "flex-col p-2" : "p-4",
        )}
      >
        <MeAvatar name={user.name} />
        {!collapsed && (
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{user.name}</p>
            <p className="truncate text-xs text-muted-foreground">
              {user.email}
            </p>
          </div>
        )}
        <Button
          variant="ghost"
          size="icon"
          onClick={signOut}
          aria-label="Log out"
          title="Log out"
        >
          <LogOut />
        </Button>
      </div>
    </aside>
  );
}
