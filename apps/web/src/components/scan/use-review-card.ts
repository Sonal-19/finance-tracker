import { useMemo, useState } from "react";

import { useCategories } from "@/hooks/use-categories";
import type { ReceiptScan } from "@/hooks/use-receipt-scan";

import type { FieldRefs } from "./reveal-targets";
import type { ScanForm } from "./scan-form";

export function useReviewCard({
  form,
  setForm,
}: {
  form: ScanForm;
  setForm: (f: (prev: ScanForm | null) => ScanForm | null) => void;
  scan: ReceiptScan | null;
  refs: FieldRefs;
  shown: (key: string) => boolean;
  valid: boolean;
  amount: number;
  saving: boolean;
  onSave: () => void;
  onMore: () => void;
  onReset: () => void;
}) {
  const { data: categories = [] } = useCategories();
  const cats = useMemo(
    () => categories.filter((c) => c.type === form.type),
    [categories, form.type],
  );
  const set = <K extends keyof ScanForm>(k: K, v: ScanForm[K]) =>
    setForm((f) => (f ? { ...f, [k]: v } : f));
  const [showItems, setShowItems] = useState(false);
  return { cats, set, showItems, setShowItems };
}

export type ReviewCardState = ReturnType<typeof useReviewCard>;
