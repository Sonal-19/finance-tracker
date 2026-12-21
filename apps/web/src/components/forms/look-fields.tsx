import { CategoryIcon } from "@/components/common/category-icon";
import { CollapsibleGrid } from "@/components/common/collapsible-grid";
import type { Category } from "@/hooks/use-categories";
import { cn } from "@/lib/utils";

import { useFieldContext } from "./form-context";

/** A visible (or screen-reader-only) group caption, styled like a Label. */
function Legend({ text, hidden }: { text: string; hidden?: boolean }) {
  return (
    <legend
      className={hidden ? "sr-only" : "mb-2 text-sm leading-none font-medium"}
    >
      {text}
    </legend>
  );
}

/** Round icon buttons (collapsed to two rows) for an icon-name field,
 * drawn in the form's current `color`. */
export function IconField({
  icons,
  color,
  legend = "Icon",
  showLegend,
  className = "grid-cols-[repeat(auto-fill,2.25rem)] gap-2",
}: {
  icons: readonly string[];
  color: string;
  legend?: string;
  showLegend?: boolean;
  className?: string;
}) {
  const field = useFieldContext<string>();
  return (
    <fieldset className="min-w-0">
      <Legend text={legend} hidden={!showLegend} />
      <CollapsibleGrid
        selectedIndex={icons.indexOf(field.state.value)}
        className={className}
      >
        {icons.map((i) => (
          <button
            key={i}
            type="button"
            aria-label={i}
            aria-pressed={field.state.value === i}
            onClick={() => field.handleChange(i)}
            className={cn(
              "grid place-items-center rounded-full p-0.5",
              field.state.value === i && "ring-2 ring-ring",
            )}
          >
            <CategoryIcon icon={i} color={color} size="sm" />
          </button>
        ))}
      </CollapsibleGrid>
    </fieldset>
  );
}

/** Colour swatches for a `#rrggbb` field. */
export function ColorField({
  colors,
  legend = "Colour",
  showLegend,
  size = "size-7",
}: {
  colors: readonly string[];
  legend?: string;
  showLegend?: boolean;
  size?: "size-7" | "size-8";
}) {
  const field = useFieldContext<string>();
  return (
    <fieldset className="min-w-0">
      <Legend text={legend} hidden={!showLegend} />
      <div className="flex flex-wrap gap-2">
        {colors.map((c) => (
          <button
            key={c}
            type="button"
            aria-label={c}
            aria-pressed={field.state.value === c}
            onClick={() => field.handleChange(c)}
            className={cn(
              "rounded-full",
              size,
              field.state.value === c &&
                "ring-2 ring-ring ring-offset-2 ring-offset-card",
            )}
            style={{ backgroundColor: c }}
          />
        ))}
      </div>
    </fieldset>
  );
}

/** Category tiles (icon + name, collapsed to two rows) for a category-id
 * field; `null` = none picked yet. */
export function CategoryField({
  categories,
  legend = "Category",
  showLegend = true,
  hint,
}: {
  categories: Category[];
  legend?: string;
  showLegend?: boolean;
  hint?: string;
}) {
  const field = useFieldContext<number | null>();
  return (
    <fieldset className="min-w-0">
      <Legend text={legend} hidden={!showLegend} />
      <CollapsibleGrid
        variant="tile"
        selectedIndex={categories.findIndex((c) => c.id === field.state.value)}
        className="grid-cols-4 gap-2 sm:grid-cols-5"
      >
        {categories.map((c) => (
          <button
            key={c.id}
            type="button"
            aria-pressed={field.state.value === c.id}
            onClick={() => field.handleChange(c.id)}
            className={cn(
              "flex flex-col items-center gap-1 rounded-xl border border-transparent p-2 text-center",
              field.state.value === c.id
                ? "border-ring bg-accent"
                : "hover:bg-muted",
            )}
          >
            <CategoryIcon icon={c.icon} color={c.color} size="sm" />
            <span className="line-clamp-2 text-[11px] leading-tight">
              {c.name}
            </span>
          </button>
        ))}
      </CollapsibleGrid>
      {hint && <p className="mt-2 text-xs text-muted-foreground">{hint}</p>}
    </fieldset>
  );
}
