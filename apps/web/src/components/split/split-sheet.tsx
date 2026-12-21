import { lazy, Suspense, useEffect, useState } from "react";

import { ResponsiveSheet } from "@/components/common/responsive-sheet";
import { PageLoader } from "@/components/common/states";
import { preloadWhenIdle } from "@/lib/preload";
import { useSplitSheet } from "@/stores/split-sheet-store";

// The form (and react-form + zod with it) loads on its own, fetched when
// the browser is idle so opening the sheet doesn't wait for it.
const loadForm = () => import("./split-form");
const SplitForm = lazy(() =>
  loadForm().then((m) => ({ default: m.SplitForm })),
);

/** The one add / edit split sheet (groups, people, transactions, chat). */
export function SplitSheet() {
  const { open, editId, prefill, close } = useSplitSheet();
  // A fresh form per opening: animated closes keep the old one mounted
  // for a moment, so unmounting alone can't be relied on to reset it.
  const [session, setSession] = useState(0);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setSession((s) => s + 1);
  }

  useEffect(() => preloadWhenIdle(loadForm), []);

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={(o) => !o && close()}
      title={
        editId
          ? "Edit split"
          : prefill.fromTransaction
            ? "Split this expense"
            : "Split an expense"
      }
    >
      <Suspense fallback={<PageLoader />}>
        <SplitForm
          key={`${session}:${editId ?? "new"}`}
          editId={editId}
          prefill={prefill}
          close={close}
          restart={() => setSession((s) => s + 1)}
        />
      </Suspense>
    </ResponsiveSheet>
  );
}
