import { createFileRoute } from "@tanstack/react-router";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";

import {
  CategorySheet,
  DeleteCategorySheet,
} from "@/components/categories/category-sheets";
import { ActionRow } from "@/components/common/action-row";
import { CategoryIcon } from "@/components/common/category-icon";
import { PageHeader } from "@/components/common/page-header";
import { Segmented } from "@/components/common/segmented";
import { PageLoader } from "@/components/common/states";
import { Button } from "@/components/ui/button";
import { type Category, useCategories } from "@/hooks/use-categories";
import type { TxnType } from "@/hooks/use-transactions";

export const Route = createFileRoute("/_app/categories")({
  component: CategoriesPage,
});

function CategoriesPage() {
  const { data = [], isLoading } = useCategories();
  const [type, setType] = useState<TxnType>("debit");
  const [editing, setEditing] = useState<Category | "new" | null>(null);
  const [deleting, setDeleting] = useState<Category | null>(null);
  const list = data.filter((c) => c.type === type);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Categories"
        description="Organise your income and expenses your way."
        actions={
          <Button onClick={() => setEditing("new")}>
            <Plus /> New category
          </Button>
        }
      />
      <Segmented
        value={type}
        onChange={setType}
        options={[
          { value: "debit", label: "Expense (Debit)" },
          { value: "credit", label: "Income (Credit)" },
        ]}
      />
      {isLoading ? (
        <PageLoader />
      ) : (
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((c) => (
            <ActionRow
              key={c.id}
              title={c.name}
              description={`${c.txnCount} transaction${c.txnCount === 1 ? "" : "s"}`}
              className="rounded-2xl border bg-card"
              actions={[
                {
                  label: "Edit",
                  icon: Pencil,
                  tone: "primary",
                  swipe: true,
                  onSelect: () => setEditing(c),
                },
                {
                  label: "Delete",
                  icon: Trash2,
                  tone: "destructive",
                  swipe: true,
                  onSelect: () => setDeleting(c),
                },
              ]}
            >
              <div className="flex items-center gap-3 p-3">
                <CategoryIcon icon={c.icon} color={c.color} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{c.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {c.txnCount} transaction{c.txnCount === 1 ? "" : "s"}
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className="swipe-inline"
                  aria-label="Edit category"
                  onClick={() => setEditing(c)}
                >
                  <Pencil />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className="swipe-inline"
                  aria-label="Delete category"
                  onClick={() => setDeleting(c)}
                >
                  <Trash2 />
                </Button>
              </div>
            </ActionRow>
          ))}
        </div>
      )}
      <CategorySheet
        value={editing}
        defaultType={type}
        onClose={() => setEditing(null)}
      />
      <DeleteCategorySheet
        value={deleting}
        all={data}
        onClose={() => setDeleting(null)}
      />
    </div>
  );
}
