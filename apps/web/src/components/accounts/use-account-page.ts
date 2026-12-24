import { useNavigate, useParams } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";

import type { EditableAccount } from "@/components/accounts/account-sheet";
import {
  useAccount,
  useDeleteAccount,
  useDeleteTransfer,
  useMakeDefaultAccount,
  useSaveAccount,
  useTransfers,
} from "@/hooks/use-accounts";
import { useSummary } from "@/hooks/use-reports";
import { useTransactions } from "@/hooks/use-transactions";
import { todayStr } from "@/lib/format";
import { useTxnSheet } from "@/stores/txn-sheet-store";

export function useAccountPage() {
  const id = Number(useParams({ from: "/_app/accounts/$accountId" }).accountId);
  const { data: a, isLoading, error } = useAccount(id);
  const month = useSummary({
    period: "month",
    date: todayStr(),
    accountId: id,
  });
  const transfers = useTransfers(id);
  const txns = useTransactions({ accountId: id });
  const save = useSaveAccount();
  const makeDefault = useMakeDefaultAccount();
  const del = useDeleteAccount();
  const delTransfer = useDeleteTransfer();
  const openNew = useTxnSheet((s) => s.openNew);
  const navigate = useNavigate();
  const [editing, setEditing] = useState<EditableAccount | null>(null);
  const [transferOpen, setTransferOpen] = useState(false);
  const [tab, setTab] = useState<"transactions" | "transfers">("transactions");

  const sentinel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = sentinel.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (
          entries[0]?.isIntersecting &&
          txns.hasNextPage &&
          !txns.isFetchingNextPage
        )
          txns.fetchNextPage();
      },
      { rootMargin: "400px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [txns]);
  return {
    a,
    isLoading,
    error,
    month,
    transfers,
    txns,
    save,
    makeDefault,
    del,
    delTransfer,
    openNew,
    navigate,
    editing,
    setEditing,
    transferOpen,
    setTransferOpen,
    tab,
    setTab,
    sentinel,
  };
}
