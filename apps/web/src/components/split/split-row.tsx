import { paidText } from "$/lib/utils/settle-order";
import { Pencil, Trash2 } from "lucide-react";

import { ActionRow } from "@/components/common/action-row";
import { CategoryIcon } from "@/components/common/category-icon";
import { confirm } from "@/components/common/confirm-dialog";
import { type Split, useDeleteSplit } from "@/hooks/use-splits";
import { formatAmount, shortDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useSplitSheet } from "@/stores/split-sheet-store";

import { BillPill } from "./split-common";

export function SplitRow({
  split,
  effect,
  left,
}: {
  split: Split;
  effect?: number;
  left?: number | null;
}) {
  const openEdit = useSplitSheet((s) => s.openEdit);
  const del = useDeleteSplit();
  const value = effect ?? split.myEffect;
  const paid = paidText(left, formatAmount);
  const icon = split.category ??
    split.group ?? { icon: "users", color: "#64748b" };
  return (
    <ActionRow
      title={split.description}
      description={`${formatAmount(split.total)} · ${shortDate(split.date)}`}
      actions={[
        {
          label: "Edit",
          icon: Pencil,
          tone: "primary",
          swipe: true,
          onSelect: () => openEdit(split.id),
        },
        {
          label: "Delete",
          icon: Trash2,
          tone: "destructive",
          swipe: true,
          onSelect: async () => {
            const ok = await confirm({
              title: "Delete this split?",
              description:
                "Balances will be recalculated and your share is removed from your expenses.",
              confirmText: "Delete",
              destructive: true,
            });
            if (ok) del.mutate(split.id);
          },
        },
      ]}
    >
      <button
        type="button"
        onClick={() => openEdit(split.id)}
        className="flex w-full items-center gap-3 px-4 py-3 text-left active:bg-muted md:hover:bg-muted/60"
      >
        <CategoryIcon icon={icon.icon} color={icon.color} />
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 font-medium">
            <span className="truncate">{split.description}</span>
            {!!split.disputes?.length && (
              <BillPill
                title={split.disputes
                  .map((d) => `${d.name}: ${d.reason}`)
                  .join("\n")}
              >
                Disputed
              </BillPill>
            )}
            {!!split.awaiting?.length && (
              <BillPill
                tone="quiet"
                title={`Waiting for ${split.awaiting.map((w) => w.name).join(", ")} to agree`}
              >
                Not agreed yet
              </BillPill>
            )}
            {paid && <BillPill tone="quiet">{paid}</BillPill>}
          </p>
          <p className="truncate text-xs text-muted-foreground">
            {[
              shortDate(split.date),
              split.group?.name,
              `${split.paidBy ? split.paidBy.name.split(" ")[0] : "You"} paid ${formatAmount(split.total)}`,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-[11px] text-muted-foreground">
            {Math.abs(value) < 0.005
              ? "not involved"
              : value > 0
                ? "you lent"
                : "you borrowed"}
          </p>
          {Math.abs(value) >= 0.005 && (
            <p
              className={cn(
                "tabular text-sm font-semibold",
                value > 0 ? "text-income" : "text-expense",
              )}
            >
              {formatAmount(Math.abs(value))}
            </p>
          )}
        </div>
      </button>
    </ActionRow>
  );
}
