import { Users } from "lucide-react";
import { lazy, Suspense, useEffect, useState } from "react";

import { CategoryIcon } from "@/components/common/category-icon";
import { ResponsiveSheet } from "@/components/common/responsive-sheet";
import { PageLoader } from "@/components/common/states";
import { AttachmentsField } from "@/components/transactions/attachments-field";
import { Button } from "@/components/ui/button";
import type { Txn } from "@/hooks/use-transactions";
import { formatAmount, shortDate } from "@/lib/format";
import { preloadWhenIdle } from "@/lib/preload";
import { useDraft } from "@/stores/draft-store";
import { useSplitSheet } from "@/stores/split-sheet-store";
import { useTxnSheet } from "@/stores/txn-sheet-store";

// The form (and react-form + zod with it) loads on its own, fetched when
// the browser is idle so the first tap on "+" doesn't wait for it.
const loadForm = () => import("./transaction-form");
const TransactionForm = lazy(() =>
  loadForm().then((m) => ({ default: m.TransactionForm })),
);

/** The one add / edit transaction sheet (FAB, dashboard, lists). */
export function TransactionSheet() {
  const { open, editing, defaultType, prefill, close } = useTxnSheet();
  // A fresh form per opening: animated closes keep the old one mounted
  // for a moment, so unmounting alone can't be relied on to reset it.
  const [session, setSession] = useState(0);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setSession((s) => s + 1);
  }

  useEffect(() => preloadWhenIdle(loadForm), []);

  // A split's "your share" row is managed by the split, so edit it there.
  if (editing?.splitId)
    return (
      <SplitShareSheet
        open={open}
        editing={editing}
        splitId={editing.splitId}
        close={close}
      />
    );

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={(o) => !o && close()}
      title={editing ? "Edit transaction" : "Add transaction"}
    >
      <Suspense fallback={<PageLoader />}>
        <TransactionForm
          key={`${session}:${editing?.id ?? defaultType}`}
          editing={editing}
          defaultType={defaultType}
          prefill={prefill}
          close={close}
          restart={() => setSession((s) => s + 1)}
        />
      </Suspense>
    </ResponsiveSheet>
  );
}

/** Your share of a split: only its files can change here. */
function SplitShareSheet({
  open,
  editing,
  splitId,
  close,
}: {
  open: boolean;
  editing: Txn;
  splitId: number;
  close: () => void;
}) {
  const openSplitEdit = useSplitSheet((s) => s.openEdit);
  const { files, setFiles } = useDraft(`txn:${editing.id}`, null);
  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={(o) => !o && close()}
      title="Your share of a split"
    >
      <div className="space-y-4">
        <div className="flex items-center gap-3 rounded-xl bg-muted p-3">
          <CategoryIcon
            icon={editing.category.icon}
            color={editing.category.color}
          />
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium">{editing.note}</p>
            <p className="text-xs text-muted-foreground">
              {editing.category.name} · {shortDate(editing.date)}
            </p>
          </div>
          <span className="tabular font-semibold">
            {formatAmount(editing.amount)}
          </span>
        </div>
        <p className="text-sm text-muted-foreground">
          Only your share of this shared bill counts as your expense. To change
          the amount, people or category, edit the split.
        </p>
        <AttachmentsField
          transactionId={editing.id}
          pending={files}
          onPendingChange={setFiles}
        />
        <Button
          size="lg"
          className="w-full"
          onClick={() => {
            close();
            openSplitEdit(splitId);
          }}
        >
          <Users /> Open split
        </Button>
      </div>
    </ResponsiveSheet>
  );
}
