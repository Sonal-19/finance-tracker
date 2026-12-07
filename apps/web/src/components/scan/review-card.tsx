import {
  ChevronDown,
  ImagePlus,
  ListChecks,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import { useMemo, useState } from "react";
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
import { useCategories } from "@/hooks/use-categories";
import type { ReceiptScan } from "@/hooks/use-receipt-scan";
import type { Currency, TxnType } from "@/hooks/use-transactions";
import { formatAmount, fromAmount, toAmount } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { FieldRefs } from "./reveal-targets";

export type ScanForm = {
  type: TxnType;
  currency: Currency;
  amount: string;
  date: string;
  note: string;
  categoryId: number | null;
  accountId: number | null;
};

const SYMBOL: Record<Currency, string> = { INR: "₹", USD: "$" };

/** What was read off the bill, editable before saving. Its fields are the
 * targets the words fly into (`refs`), and fade in as they land (`shown`). */
export function ReviewCard({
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

      <div
        className={cn("scan-field space-y-2", shown("amount") && "scan-landed")}
      >
        <div
          className={cn(
            "flex items-center gap-2 rounded-2xl border-2 px-4 py-1.5 focus-within:border-ring",
            form.type === "credit" ? "border-income/30" : "border-expense/30",
          )}
        >
          <span
            className={cn(
              "text-3xl font-bold",
              form.type === "credit" ? "text-income" : "text-expense",
            )}
          >
            {SYMBOL[form.currency]}
          </span>
          <input
            ref={refs.amount}
            aria-label={`Amount in ${form.currency}`}
            inputMode="decimal"
            placeholder="0"
            className="tabular min-w-0 flex-1 bg-transparent py-1 text-4xl font-bold outline-none placeholder:text-muted-foreground/40"
            value={form.amount}
            onChange={(e) => {
              const v = e.target.value.replace(/[^\d.]/g, "");
              if (/^\d{0,10}(\.\d{0,2})?$/.test(v)) set("amount", v);
            }}
          />
          {form.currency === "USD" && (
            <span className="rounded-md bg-muted px-2 py-1 text-xs font-semibold">
              USD
            </span>
          )}
        </div>
        {scan && scan.candidates.length > 1 && (
          <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1">
            {scan.candidates.map((c) => {
              const active = toAmount(Number(form.amount)) === c.amount;
              return (
                <button
                  key={`${c.amount}-${c.label}`}
                  type="button"
                  onClick={() => set("amount", String(fromAmount(c.amount)))}
                  className={cn(
                    "shrink-0 rounded-full border px-3 py-1 text-xs transition-colors",
                    active
                      ? "border-primary bg-accent font-semibold"
                      : "hover:bg-muted",
                  )}
                >
                  {c.label ? `${c.label} · ` : ""}
                  <span className="tabular">
                    {form.currency === "USD"
                      ? `$${(c.amount / 100).toFixed(2)}`
                      : formatAmount(c.amount)}
                  </span>
                </button>
              );
            })}
          </div>
        )}
        {!scan?.amount && (
          <p className="text-xs text-muted-foreground">
            Couldn't spot the total. Type it in.
          </p>
        )}
      </div>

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
            <SelectContent className="z-[70]">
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

      {scan && scan.items.length > 0 && (
        <div className="rounded-xl border">
          <button
            type="button"
            className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm"
            onClick={() => setShowItems((s) => !s)}
            aria-expanded={showItems}
          >
            <ListChecks className="size-4 text-primary" />
            <span className="flex-1 font-medium">
              {scan.items.length} item
              {scan.items.length === 1 ? "" : "s"} on the bill
            </span>
            <ChevronDown
              className={cn(
                "size-4 transition-transform",
                showItems && "rotate-180",
              )}
            />
          </button>
          {showItems && (
            <ul className="space-y-1 border-t px-3 py-2 text-sm">
              {scan.items.map((it, k) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: a fixed list read off the bill
                <li key={k} className="flex gap-2">
                  <span className="min-w-0 flex-1 truncate">
                    {it.qty && it.qty > 1 ? `${it.qty} × ` : ""}
                    {it.name}
                  </span>
                  {it.amount !== null && (
                    <span className="tabular text-muted-foreground">
                      {form.currency === "USD"
                        ? `$${(it.amount / 100).toFixed(2)}`
                        : formatAmount(it.amount)}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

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
