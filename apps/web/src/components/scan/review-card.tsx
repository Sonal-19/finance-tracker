import {
  ImagePlus,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";

import { AccountPicker } from "@/components/app/pickers";
import { CategoryIcon } from "@/components/common/category-icon";
import { DateInput } from "@/components/common/date-input";
import { Segmented } from "@/components/common/segmented";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { ReceiptScan } from "@/hooks/use-receipt-scan";
import { formatAmount } from "@/lib/format";
import { cn } from "@/lib/utils";

import type { FieldRefs } from "./reveal-targets";
import { ReviewAmount } from "./review-amount";
import { ReviewItems } from "./review-items";
import type { ScanForm } from "./scan-form";
import { useReviewCard } from "./use-review-card";

export function ReviewCard(props: {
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
  const {
    form,
    setForm,
    scan,
    refs,
    shown,
    valid,
    amount,
    saving,
    onSave,
    onMore,
    onReset,
  } = props;
  const state = useReviewCard(props);
  const { cats, set } = state;

  return (
    <div className="space-y-4">
      <Segmented
        className="w-full"
        size="sm"
        value={form.type}
        onChange={(t) =>
          setForm((f) => (f ? { ...f, type: t, categoryId: null } : f))
        }
        options={[
          { value: "debit", label: "Expense" },
          { value: "credit", label: "Income" },
        ]}
      />

      <ReviewAmount
        {...state}
        shown={shown}
        form={form}
        refs={refs}
        scan={scan}
      />

      <div
        className={cn("scan-field space-y-2", shown("note") && "scan-landed")}
      >
        <Label htmlFor="scan-note">Note</Label>
        <Input
          ref={refs.note}
          id="scan-note"
          maxLength={500}
          value={form.note}
          placeholder="What was it?"
          onChange={(e) => set("note", e.target.value)}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-1">
        <div
          className={cn("scan-field space-y-2", shown("date") && "scan-landed")}
        >
          <Label htmlFor="scan-date">Date</Label>
          <div ref={refs.date}>
            <DateInput
              id="scan-date"
              max="2100-12-31"
              value={form.date}
              onChange={(v) => set("date", v)}
            />
          </div>
          {!scan?.date && (
            <p className="text-xs text-muted-foreground">
              No date found, so it's today.
            </p>
          )}
        </div>

        <div
          className={cn(
            "scan-field space-y-2",
            shown("category") && "scan-landed",
          )}
        >
          <Label>Category</Label>
          <Select
            value={form.categoryId ? String(form.categoryId) : ""}
            onValueChange={(v) => set("categoryId", Number(v))}
          >
            <SelectTrigger
              ref={refs.category}
              className="w-full"
              aria-label="Category"
            >
              <SelectValue placeholder="Pick a category" />
            </SelectTrigger>
            <SelectContent className="z-70">
              {cats.map((c) => (
                <SelectItem key={c.id} value={String(c.id)}>
                  <CategoryIcon
                    icon={c.icon}
                    color={c.color}
                    size="sm"
                    className="size-6 [&_svg]:size-3.5"
                  />
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {scan?.category && form.categoryId === scan.category.id && (
            <p className="flex items-center gap-1 text-xs text-muted-foreground">
              <Sparkles className="size-3 text-primary" />
              {scan.category.reason}
            </p>
          )}
        </div>
      </div>

      <div
        ref={refs.account}
        className={cn("scan-field", shown("account") && "scan-landed")}
      >
        <AccountPicker
          label={form.type === "credit" ? "Received in" : "Paid via"}
          value={form.accountId}
          onChange={(id) => set("accountId", id)}
        />
        {scan?.account && form.accountId === scan.account.id && (
          <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
            <Sparkles className="size-3 text-primary" />
            {scan.account.reason}
          </p>
        )}
      </div>

      <ReviewItems {...state} scan={scan} form={form} />

      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <ImagePlus className="size-3.5" /> The photo is attached to the entry.
      </p>

      <div className="flex flex-col gap-2 pt-1">
        <Button size="lg" disabled={!valid || saving} onClick={onSave}>
          {saving
            ? "Saving…"
            : `Add ${form.type === "credit" ? "income" : "expense"}${
                amount > 0
                  ? ` · ${form.currency === "USD" ? `$${form.amount}` : formatAmount(amount)}`
                  : ""
              }`}
        </Button>
        <div className="flex gap-2">
          <Button variant="outline" className="flex-1" onClick={onMore}>
            <SlidersHorizontal /> More options
          </Button>
          <Button variant="outline" className="flex-1" onClick={onReset}>
            <RotateCcw /> Scan another
          </Button>
        </div>
      </div>
    </div>
  );
}
