import { useQueryClient } from "@tanstack/react-query";
import { useHeaderHeight } from "expo-router/react-navigation";
import { useState } from "react";

import { useBookMenu } from "@/components/book-switcher";
import { useScanButton } from "@/components/scan-button";
import { useBookScope } from "@/lib/book-scope";
import { useFreshHome } from "@/lib/fresh-home";
import { haptic } from "@/lib/haptics";
import { useInbox } from "@/lib/notifications";
import { useRipple, useTapGuard } from "@/lib/press";
import { useBudget, useMe, useTransactions } from "@/lib/queries";
import {
  useMonthSummary,
  useTodaySummary,
  useTotalBalance,
} from "@/lib/reports";
import { useSeasonScene } from "@/lib/season-scene";
import { useIsGuest } from "@/lib/session";
import { useColors } from "@/lib/theme";
import { useToolbarIcon } from "@/lib/toolbar-icons";

export function useHome() {
  const c = useColors();
  const qc = useQueryClient();
  const me = useMe();
  const { bookId } = useBookScope();
  const summary = useMonthSummary(bookId);
  const today = useTodaySummary(bookId);
  const balance = useTotalBalance();
  const budget = useBudget(bookId);
  const recent = useTransactions(bookId);
  const guest = useIsGuest();
  const tap = useTapGuard();
  const unread = useInbox().data?.unread ?? 0;
  const bookMenu = useBookMenu();
  const tb_bell = useToolbarIcon(unread ? "bell.badge" : "bell");
  const scanButton = useScanButton();
  const stopScene = useSeasonScene();
  const ripple = useRipple();
  const barHeight = useHeaderHeight();
  const [meGone, setMeGone] = useState(false);
  useFreshHome();
  const refresh = async () => {
    haptic("light");
    await qc.invalidateQueries();
  };

  const current = summary.data?.current;
  const firstName = me.data?.name.split(" ")[0];
  const latest = recent.data?.pages[0]?.items.slice(0, 8) ?? [];
  const overall = budget.data?.overall;
  const progress =
    overall?.budget && current
      ? Math.min(1, current.expense / overall.budget)
      : null;
  return {
    c,
    me,
    summary,
    today,
    balance,
    recent,
    guest,
    tap,
    unread,
    bookMenu,
    tb_bell,
    scanButton,
    stopScene,
    ripple,
    barHeight,
    meGone,
    setMeGone,
    refresh,
    current,
    firstName,
    latest,
    overall,
    progress,
  };
}

export type HomeState = ReturnType<typeof useHome>;
