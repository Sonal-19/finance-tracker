import { type ReactNode, useId } from "react";

import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";

import { useFieldContext } from "./form-context";

/** A labelled on/off row (label, hint, switch) for a boolean field. */
export function SwitchField({
  label,
  hint,
  className = "rounded-xl bg-muted/60 p-3",
  onToggle,
}: {
  label: ReactNode;
  hint?: ReactNode;
  className?: string;
  /** Runs before the change is stored (to set fields that go with it). */
  onToggle?: (on: boolean) => void;
}) {
  const field = useFieldContext<boolean>();
  const id = useId();
  return (
    <div className={cn("flex items-center justify-between gap-3", className)}>
      <div>
        <label htmlFor={id} className="text-sm font-medium">
          {label}
        </label>
        {hint && (
          <p id={`${id}-hint`} className="text-xs text-muted-foreground">
            {hint}
          </p>
        )}
      </div>
      <Switch
        id={id}
        aria-describedby={hint ? `${id}-hint` : undefined}
        checked={field.state.value}
        onCheckedChange={(on) => {
          onToggle?.(on);
          field.handleChange(on);
        }}
      />
    </div>
  );
}

/** Stacked choice cards (title + hint) for an enum field. */
export function OptionCardsField<T extends string>({
  legend,
  options,
}: {
  legend: string;
  options: readonly { value: T; label: string; hint: string }[];
}) {
  const field = useFieldContext<T>();
  return (
    <fieldset className="min-w-0 space-y-2">
      <legend className="mb-2 text-sm leading-none font-medium">
        {legend}
      </legend>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={field.state.value === o.value}
          onClick={() => field.handleChange(o.value)}
          className={cn(
            "block w-full rounded-xl border p-3 text-left transition-colors",
            field.state.value === o.value
              ? "border-primary bg-accent"
              : "hover:bg-muted",
          )}
        >
          <span className="block text-sm font-medium">{o.label}</span>
          <span className="block text-xs text-muted-foreground">{o.hint}</span>
        </button>
      ))}
    </fieldset>
  );
}

/** A grid of filled toggle buttons (two per row) for an enum field. */
export function ChoiceGridField<T extends string>({
  legend,
  options,
}: {
  legend: string;
  options: readonly { value: T; label: string }[];
}) {
  const field = useFieldContext<T>();
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 text-sm leading-none font-medium">
        {legend}
      </legend>
      <div className="grid grid-cols-2 gap-2">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            aria-pressed={field.state.value === o.value}
            onClick={() => field.handleChange(o.value)}
            className={cn(
              "rounded-xl border px-3 py-2.5 text-sm transition-colors",
              field.state.value === o.value
                ? "border-primary bg-primary text-primary-foreground"
                : "hover:bg-muted",
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
