import { useState } from "react";

import { zDateInput } from "@/_definitions/form-fields.z";
import { SectionCard } from "@/components/app/section-card";
import { useAppForm } from "@/components/forms/app-form";
import { useAgentTotals } from "@/hooks/use-agent-session";
import { formatAmount } from "@/lib/format";

export function AddUp({ today }: { today: string }) {
  const [range, setRange] = useState<{ from: string; to: string } | null>(null);
  const totals = useAgentTotals(range);
  const form = useAppForm({
    defaultValues: { from: `${today.slice(0, 7)}-01`, to: today },
    onSubmit: ({ value }) => setRange(value),
  });
  const data = totals.data;
  const rows = data && [...data.expenseByCategory, ...data.incomeByCategory];
  return (
    <SectionCard title="Add up any dates">
      <form
        noValidate
        className="grid gap-4 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          form.handleSubmit();
        }}
      >
        <form.AppField name="from" validators={{ onSubmit: zDateInput }}>
          {(f) => <f.DateField label="From" />}
        </form.AppField>
        <form.AppField name="to" validators={{ onSubmit: zDateInput }}>
          {(f) => <f.DateField label="To" />}
        </form.AppField>
        <form.AppForm>
          <form.SubmitButton className="sm:col-span-2" variant="outline">
            Add up
          </form.SubmitButton>
        </form.AppForm>
      </form>
      {totals.error && (
        <p role="alert" className="mt-4 text-sm text-destructive">
          {totals.error.message}
        </p>
      )}
      {data && (
        <div className="mt-4 space-y-3 text-sm">
          <p>
            {data.current.count} transactions: income{" "}
            {formatAmount(data.current.income)}, expenses{" "}
            {formatAmount(data.current.expense)}, left over{" "}
            {formatAmount(data.current.net)}.
          </p>
          <p className="text-muted-foreground">Basis: {data.basis}</p>
          <table className="w-full">
            <thead className="text-left text-muted-foreground">
              <tr>
                <th className="py-1 font-medium">Category</th>
                <th className="py-1 font-medium">Type</th>
                <th className="py-1 text-right font-medium">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows?.map((c) => (
                <tr key={`${c.id}-${c.type}`}>
                  <td className="py-1.5">{c.name}</td>
                  <td className="py-1.5">
                    {c.type === "credit" ? "Income" : "Expense"}
                  </td>
                  <td className="tabular py-1.5 text-right">
                    {formatAmount(c.total)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <table className="w-full">
            <thead className="text-left text-muted-foreground">
              <tr>
                <th className="py-1 font-medium">Payment method</th>
                <th className="py-1 text-right font-medium">Count</th>
                <th className="py-1 text-right font-medium">Income</th>
                <th className="py-1 text-right font-medium">Expenses</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {data.byAccount.map((a) => (
                <tr key={a.id}>
                  <td className="py-1.5">{a.name}</td>
                  <td className="tabular py-1.5 text-right">{a.count}</td>
                  <td className="tabular py-1.5 text-right">
                    {formatAmount(a.income)}
                  </td>
                  <td className="tabular py-1.5 text-right">
                    {formatAmount(a.expense)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </SectionCard>
  );
}
