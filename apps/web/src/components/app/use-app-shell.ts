import { useRouterState } from "@tanstack/react-router";
import * as React from "react";

import { usePublicConfig } from "@/hooks/use-passkeys";
import { bindingText, useShortcutMap } from "@/hooks/use-shortcuts";
import { useUserConfig } from "@/hooks/use-user-config";
import { setHapticsEnabled } from "@/lib/haptics";
import { syncPush } from "@/lib/push";
import type { AppUser } from "@/stores/auth-store";
import { useTxnSheet } from "@/stores/txn-sheet-store";
import { useUiStore } from "@/stores/ui-store";

import { navFor } from "./nav-items";
import { useLaunchAction, useShortcutHandlers } from "./use-shell-actions";
import { useSignOut } from "./user-menu";

export function useAppShell({
  user,
}: {
  user: AppUser;
  children: React.ReactNode;
}) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const openNew = useTxnSheet((s) => s.openNew);
  const signOut = useSignOut();
  const nav = navFor(user);
  const notice = usePublicConfig().data?.notice;
  const collapsed = useUiStore((s) => s.sidebarCollapsed);
  const toggleSidebar = useUiStore((s) => s.toggleSidebar);
  const setShortcutsOpen = useUiStore((s) => s.setShortcutsOpen);
  const keys = useShortcutMap();
  const hapticsOn = useUserConfig().data?.GESTURES?.HAPTICS !== "off";
  React.useEffect(() => setHapticsEnabled(hapticsOn), [hapticsOn]);
  const withKeys = (label: string, binding?: string) =>
    binding ? `${label} (${bindingText(binding)})` : label;
  useShortcutHandlers();
  useLaunchAction();
  React.useEffect(() => {
    void syncPush(user.id);
  }, [user.id]);
  return {
    pathname,
    openNew,
    signOut,
    nav,
    notice,
    collapsed,
    toggleSidebar,
    setShortcutsOpen,
    keys,
    withKeys,
  };
}

export type AppShellState = ReturnType<typeof useAppShell>;
