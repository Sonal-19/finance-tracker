import { simulateCvd, type Vision } from "$/lib/utils/color-math";
import { themeCss } from "$/lib/utils/theme";
import { type Palette, type ThemeMode } from "$/lib/utils/theme-tokens";

import { cn } from "@/lib/utils";

const VISIONS: { id: Vision | "normal"; label: string }[] = [
  { id: "normal", label: "Normal" },
  { id: "protanopia", label: "Protan" },
  { id: "deuteranopia", label: "Deutan" },
  { id: "tritanopia", label: "Tritan" },
];

export function ThemePreview({
  palette,
  mode,
}: {
  palette: Palette;
  mode: ThemeMode;
}) {
  const vars = themeCss(palette, mode) as React.CSSProperties;
  return (
    <div
      style={vars}
      className={cn(
        "space-y-3 rounded-2xl border bg-background p-3 text-foreground",
        mode !== "light" && "dark",
      )}
    >
      <div className="rounded-xl bg-linear-to-br from-hero to-hero-end p-3 text-white">
        <p className="text-xs text-white/80">Spent this month</p>
        <p className="tabular text-xl font-bold">₹24,580.00</p>
      </div>
      <div className="space-y-3 rounded-xl border bg-card p-3">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">Groceries</p>
            <p className="truncate text-xs text-muted-foreground">
              Today · UPI · <span className="text-primary">Edit</span>
            </p>
          </div>
          <div className="text-right text-sm font-semibold">
            <p className="tabular text-expense">−₹1,240.00</p>
            <p className="tabular text-income">+₹52,000.00</p>
          </div>
        </div>
        <p className="text-xs text-warning">Food budget: 86% used</p>
        <div className="space-y-1.5">
          {VISIONS.map((v) => {
            const inc =
              v.id === "normal"
                ? palette.chartIncome
                : simulateCvd(palette.chartIncome, v.id);
            const exp =
              v.id === "normal"
                ? palette.chartExpense
                : simulateCvd(palette.chartExpense, v.id);
            return (
              <div key={v.id} className="flex items-center gap-2">
                <span className="w-12 shrink-0 text-[11px] text-muted-foreground">
                  {v.label}
                </span>
                <span
                  className="h-2.5 w-[55%] rounded-full"
                  style={{ backgroundColor: inc }}
                />
                <span
                  className="h-2.5 w-[35%] rounded-full"
                  style={{ backgroundColor: exp }}
                />
              </div>
            );
          })}
        </div>
        <div className="flex flex-wrap gap-2">
          <span className="rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground">
            Save
          </span>
          <span className="rounded-md border bg-secondary px-3 py-1.5 text-xs font-medium">
            Cancel
          </span>
          <span className="rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-accent-foreground">
            Selected
          </span>
          <span className="rounded-md bg-destructive px-3 py-1.5 text-xs font-medium text-destructive-foreground">
            Delete
          </span>
        </div>
      </div>
    </div>
  );
}
