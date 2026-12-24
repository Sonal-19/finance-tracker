import { Megaphone } from "lucide-react";
import * as React from "react";

import { ChatFabHost } from "@/components/chat-fab/chat-fab-host";
import { Logo } from "@/components/common/logo";
import { ScanButton, ScannerHost } from "@/components/scan/scan-button";
import { SplitSheet } from "@/components/split/split-sheet";
import { TransactionSheet } from "@/components/transactions/transaction-sheet";
import { cn } from "@/lib/utils";
import type { AppUser } from "@/stores/auth-store";

import { BookSwitcher } from "./book-switcher";
import { NotificationBell } from "./notification-bell";
import { ShortcutsDialog } from "./shortcuts";
import { Sidebar } from "./sidebar";
import { SyncStatus } from "./sync-status";
import { TabBar } from "./tab-bar";
import { useAppShell } from "./use-app-shell";
import { UserMenu } from "./user-menu";

export function AppShell(props: { user: AppUser; children: React.ReactNode }) {
  const { user, children } = props;
  const state = useAppShell(props);
  const { pathname, notice, collapsed } = state;

  return (
    <div
      className={cn(
        "min-h-dvh md:grid md:transition-[grid-template-columns] md:duration-200",
        collapsed
          ? "md:grid-cols-[68px_1fr]"
          : "md:grid-cols-[220px_1fr] lg:grid-cols-[268px_1fr]",
      )}
    >
      <Sidebar {...state} user={user} />

      <div className="flex min-w-0 flex-col">
        <header className="glass-bar pt-safe sticky top-0 z-30 border-b bg-background/85 backdrop-blur-lg">
          <div className="flex h-14 items-center justify-between gap-3 px-4 md:h-16 md:px-6 lg:px-8">
            <div className="flex min-w-0 flex-1 items-center gap-2 md:hidden">
              <Logo withText={false} iconClassName="size-7 rounded-md" />
              <span className="min-w-0 leading-tight">
                <span className="block truncate font-semibold">
                  @{user.username}
                </span>
              </span>
            </div>
            <p className="hidden min-w-0 truncate text-sm text-muted-foreground md:block">
              Hello,{" "}
              <span className="font-medium text-foreground">
                @{user.username}
              </span>{" "}
              👋
            </p>
            <div className="flex shrink-0 items-center gap-2">
              <div className="md:hidden">
                <SyncStatus compact />
              </div>
              <BookSwitcher />
              <ScanButton variant="icon" />
              <NotificationBell />
              <UserMenu user={user} />
            </div>
          </div>
        </header>

        {notice && (
          <div
            role="status"
            className="flex items-start gap-2 border-b bg-accent px-4 py-2.5 text-sm text-accent-foreground md:px-6 lg:px-8"
          >
            <Megaphone className="mt-0.5 size-4 shrink-0" />
            <p className="min-w-0 whitespace-pre-line wrap-break-word">
              {notice}
            </p>
          </div>
        )}

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-4 pb-28 md:px-6 md:pt-6 md:pb-10 lg:px-8">
          {children}
        </main>
      </div>

      <TabBar {...state} />

      <ChatFabHost pathname={pathname} />
      <TransactionSheet />
      <SplitSheet />
      <ScannerHost />
      <ShortcutsDialog />
    </div>
  );
}
