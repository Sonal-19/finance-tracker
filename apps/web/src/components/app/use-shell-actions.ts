import { useNavigate } from "@tanstack/react-router";
import * as React from "react";

import { useScanAvailable } from "@/hooks/use-receipt-scan";
import { useGlobalShortcuts, useShortcutMap } from "@/hooks/use-shortcuts";
import { syncNow } from "@/lib/offline/sync";
import { useScanStore } from "@/stores/scan-store";
import { useSplitSheet } from "@/stores/split-sheet-store";
import { useTxnSheet } from "@/stores/txn-sheet-store";
import { useUiStore } from "@/stores/ui-store";

export function useShortcutHandlers() {
  const navigate = useNavigate();
  const openNew = useTxnSheet((s) => s.openNew);
  const openSplit = useSplitSheet((s) => s.openNew);
  const openScan = useScanStore((s) => s.openScan);
  const { data: scanAvailable } = useScanAvailable();
  const toggleSidebar = useUiStore((s) => s.toggleSidebar);
  const setShortcutsOpen = useUiStore((s) => s.setShortcutsOpen);
  const go = (to: string) => () => navigate({ to });
  useGlobalShortcuts(useShortcutMap(), {
    addExpense: () => openNew("debit"),
    addIncome: () => openNew("credit"),
    addSplit: () => openSplit(),
    scanReceipt: () => {
      if (scanAvailable) openScan();
    },
    goDashboard: go("/dashboard"),
    goTransactions: go("/transactions"),
    goReports: go("/reports"),
    goAccounts: go("/accounts"),
    goBooks: go("/books"),
    goEvents: go("/events"),
    goSplit: go("/split"),
    goBudgets: go("/budgets"),
    goGoals: go("/goals"),
    goRecurring: go("/recurring"),
    goCategories: go("/categories"),
    goSettings: go("/settings"),
    search: async () => {
      if (!location.pathname.startsWith("/transactions"))
        await navigate({ to: "/transactions" });
      requestAnimationFrame(() =>
        document
          .querySelector<HTMLInputElement>("[data-search-input]")
          ?.focus(),
      );
    },
    toggleSidebar,
    syncNow: () => void syncNow(),
    showShortcuts: () => setShortcutsOpen(true),
    submitForm: () => {
      const form =
        document.querySelector<HTMLFormElement>(
          '[role="dialog"][data-state="open"] form',
        ) ?? (document.activeElement as HTMLInputElement | null)?.form;
      form?.requestSubmit();
    },
  });
}

export function useLaunchAction() {
  const openNew = useTxnSheet((s) => s.openNew);
  React.useEffect(() => {
    const url = new URL(window.location.href);
    const type = url.searchParams.get("new");
    if (type !== "debit" && type !== "credit") return;
    openNew(type);
    url.searchParams.delete("new");
    history.replaceState(history.state, "", url);
  }, [openNew]);
}
