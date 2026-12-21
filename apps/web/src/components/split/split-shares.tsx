import { CURRENCY_SYMBOL } from "$/lib/utils/currency";
import { useSelector } from "@tanstack/react-form";

import { inputToAmount } from "@/_definitions/form-fields.z";
import { idOf, splitPreview } from "@/_definitions/split.z";
import { CategoryIcon } from "@/components/common/category-icon";
import { withForm } from "@/components/forms/app-form";
import { PersonFace } from "@/components/split/person-face";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useCategories } from "@/hooks/use-categories";
import { formatAmount } from "@/lib/format";
import { SPLIT_METHODS } from "@/lib/split";
import { cn } from "@/lib/utils";

import { splitFormOptions, useNameOf } from "./split-people";

/** How it's split, each person's input and resulting share. */
export const SplitShareRows = withForm({
  ...splitFormOptions,
  render: function Render({ form }) {
    const nameOf = useNameOf();
    const [method, selected] = useSelector(
      form.store,
      (s) => [s.values.method, s.values.selected] as const,
    );
    // Shares follow every keystroke in the total and the rows.
    const preview = useSelector(form.store, (s) => splitPreview(s.values), {
      compare: (a, b) => JSON.stringify(a) === JSON.stringify(b),
    });
    const hasTotal = useSelector(
      form.store,
      (s) => inputToAmount(s.values.total) > 0,
    );
    const suffix = {
      equal: "",
      exact: CURRENCY_SYMBOL,
      percent: "%",
      shares: "×",
    }[method];
    return (
      <div className="space-y-3">
        <form.AppField name="method">
          {(f) => (
            <f.SegmentedField
              legend="Split method"
              size="sm"
              options={SPLIT_METHODS}
            />
          )}
        </form.AppField>
        <form.Field name="values">
          {(f) => (
            <ul className="divide-y rounded-xl border">
              {selected.map((k) => (
                <li key={k} className="flex items-center gap-3 px-3 py-2">
                  <PersonFace
                    name={nameOf(k)}
                    personId={idOf(k)}
                    className="size-8 text-xs"
                  />
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">
                    {nameOf(k)}
                  </span>
                  {method !== "equal" && (
                    <div className="relative w-24">
                      <Input
                        aria-label={`${nameOf(k)} ${method}`}
                        inputMode="decimal"
                        value={f.state.value[k] ?? ""}
                        onChange={(e) =>
                          f.handleChange({
                            ...f.state.value,
                            [k]: e.target.value.replace(/[^\d.]/g, ""),
                          })
                        }
                        onBlur={f.handleBlur}
                        className="h-10 pr-7 text-right md:h-9"
                        placeholder="0"
                      />
                      <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-xs text-muted-foreground">
                        {suffix}
                      </span>
                    </div>
                  )}
                  <span className="tabular w-24 text-right text-sm font-semibold">
                    {formatAmount(preview.amounts[k] ?? 0)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </form.Field>
        {preview.error && hasTotal && (
          <p role="alert" className="text-sm text-warning">
            {preview.error}
          </p>
        )}
      </div>
    );
  },
});

/** "Add my share to my expenses" and the category it goes in. */
export const SplitOwnShare = withForm({
  ...splitFormOptions,
  render: function Render({ form }) {
    const { data: categories = [] } = useCategories();
    const debitCats = categories.filter((c) => c.type === "debit");
    const meIn = useSelector(form.store, (s) =>
      s.values.selected.includes("me"),
    );
    const myShare = useSelector(form.store, (s) =>
      s.values.selected.includes("me")
        ? (splitPreview(s.values).amounts.me ?? 0)
        : 0,
    );
    if (!meIn) return null;
    return (
      <div className="space-y-3 rounded-xl bg-muted/60 p-3">
        <form.Field name="recordExpense">
          {(f) => (
            <div className="flex items-center justify-between gap-3">
              <div>
                <label htmlFor="split-record" className="text-sm font-medium">
                  Add my share to my expenses
                </label>
                <p className="text-xs text-muted-foreground">
                  Only {formatAmount(myShare)} counts in your reports & budgets.
                </p>
              </div>
              <Switch
                id="split-record"
                checked={f.state.value}
                onCheckedChange={f.handleChange}
              />
            </div>
          )}
        </form.Field>
        <form.Subscribe selector={(s) => s.values.recordExpense}>
          {(record) =>
            record && (
              <form.Field name="categoryId">
                {(f) => (
                  <fieldset className="min-w-0">
                    <legend className="sr-only">Category for your share</legend>
                    <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
                      {debitCats.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          aria-pressed={f.state.value === c.id}
                          onClick={() => f.handleChange(c.id)}
                          className={cn(
                            "flex w-18 shrink-0 flex-col items-center gap-1 rounded-xl border border-transparent p-1.5 text-center",
                            f.state.value === c.id
                              ? "border-ring bg-card"
                              : "hover:bg-card/60",
                          )}
                        >
                          <CategoryIcon
                            icon={c.icon}
                            color={c.color}
                            size="sm"
                          />
                          <span className="line-clamp-2 text-[10px] leading-tight">
                            {c.name}
                          </span>
                        </button>
                      ))}
                    </div>
                  </fieldset>
                )}
              </form.Field>
            )
          }
        </form.Subscribe>
      </div>
    );
  },
});

/** One line on who paid and who owes what. */
export const SplitSummary = withForm({
  ...splitFormOptions,
  render: function Render({ form }) {
    const nameOf = useNameOf();
    const s = useSelector(
      form.store,
      (st) => {
        const preview = splitPreview(st.values);
        const meIn = st.values.selected.includes("me");
        return {
          total: inputToAmount(st.values.total),
          error: preview.error,
          meIn,
          myShare: meIn ? (preview.amounts.me ?? 0) : 0,
          payer: st.values.paidBy,
        };
      },
      { compare: (a, b) => JSON.stringify(a) === JSON.stringify(b) },
    );
    if (!(s.total > 0) || s.error) return null;
    return (
      <p className="rounded-xl border border-dashed p-3 text-center text-sm">
        {s.payer === "me" ? (
          <>
            You paid <b>{formatAmount(s.total)}</b>
            {s.meIn && <> · your share {formatAmount(s.myShare)}</>} ·{" "}
            <b className="text-income">
              others owe you {formatAmount(s.total - s.myShare)}
            </b>
          </>
        ) : (
          <>
            {nameOf(s.payer)} paid <b>{formatAmount(s.total)}</b> ·{" "}
            <b className="text-expense">
              you owe {nameOf(s.payer).split(" ")[0]} {formatAmount(s.myShare)}
            </b>
          </>
        )}
      </p>
    );
  },
});
