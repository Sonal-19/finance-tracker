import type { ReactNode } from "react";

import {
  AccountPicker,
  BookPicker,
  EventPicker,
} from "@/components/app/pickers";
import { DateInput } from "@/components/common/date-input";
import { Segmented } from "@/components/common/segmented";
import { TimeInput } from "@/components/common/time-input";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import { FieldShell, type ShellProps } from "./field-shell";
import { useFieldChange, useFieldContext, useFieldError } from "./form-context";

/** A `yyyy-MM-dd` date field (dd/MM/yyyy input with a calendar), with
 * optional one-tap presets (Today, Yesterday) before it. */
export function DateField({
  label,
  hint,
  required,
  className,
  inputClassName,
  min,
  max,
  presets,
}: ShellProps & {
  inputClassName?: string;
  min?: string;
  max?: string;
  presets?: { value: string; label: string }[];
}) {
  const field = useFieldContext<string>();
  const change = useFieldChange<string>();
  const error = useFieldError();
  return (
    <FieldShell
      label={label}
      hint={hint}
      required={required}
      className={className}
      error={error}
    >
      {(a11y) => {
        const input = (
          <DateInput
            id={a11y.id}
            aria-invalid={a11y["aria-invalid"]}
            aria-describedby={a11y["aria-describedby"]}
            min={min}
            max={max}
            value={field.state.value}
            onChange={change}
            onBlur={field.handleBlur}
            className={inputClassName}
          />
        );
        if (!presets) return input;
        return (
          <div className="flex gap-2">
            {presets.map((p) => (
              <Button
                key={p.value}
                type="button"
                size="sm"
                variant={field.state.value === p.value ? "default" : "outline"}
                onClick={() => change(p.value)}
                className="h-11 md:h-9"
              >
                {p.label}
              </Button>
            ))}
            {input}
          </div>
        );
      }}
    </FieldShell>
  );
}

/** Pill toggle for a two-to-four-way choice (an enum field). Option values
 * must be typed (`as const` or an explicit union) to keep the field typed. */
export function SegmentedField<T extends string>({
  legend,
  options,
  size,
  className,
  showLegend,
}: {
  /** Read by screen readers only (unless `showLegend`); the options say
   * what they are. */
  legend: string;
  options: readonly { value: T; label: ReactNode }[];
  size?: "sm" | "md";
  className?: string;
  showLegend?: boolean;
}) {
  const field = useFieldContext<T>();
  return (
    <fieldset className="min-w-0">
      <legend
        className={
          showLegend ? "mb-2 text-sm leading-none font-medium" : "sr-only"
        }
      >
        {legend}
      </legend>
      <Segmented
        className={cn("w-full", className)}
        size={size}
        value={field.state.value}
        onChange={field.handleChange}
        options={[...options]}
      />
    </fieldset>
  );
}

/** Payment method chips. `fallback` is shown selected while the field is
 * still empty (the default account, applied on submit). */
export function AccountField({
  label,
  exclude,
  fallback,
}: {
  label?: string;
  exclude?: number | null;
  fallback?: number | null;
}) {
  const field = useFieldContext<number | null>();
  return (
    <AccountPicker
      label={label}
      exclude={exclude}
      value={field.state.value ?? fallback ?? null}
      onChange={field.handleChange}
    />
  );
}

/** Book chips (hidden while the user has one book). */
export function BookField({ fallback }: { fallback?: number | null }) {
  const field = useFieldContext<number | null>();
  return (
    <BookPicker
      value={field.state.value ?? fallback ?? null}
      onChange={field.handleChange}
    />
  );
}

/** Event chips for the entry's `date` (hidden with no events). */
export function EventField({ date }: { date?: string }) {
  const field = useFieldContext<number | null>();
  return (
    <EventPicker
      value={field.state.value}
      onChange={field.handleChange}
      date={date}
    />
  );
}

/** A 24-hour `HH:mm` time field with the app's time picker. */
export function TimeField({ label, hint, required, className }: ShellProps) {
  const field = useFieldContext<string>();
  const error = useFieldError();
  return (
    <FieldShell
      label={label}
      hint={hint}
      required={required}
      className={className}
      error={error}
    >
      {(a11y) => (
        <TimeInput
          id={a11y.id}
          value={field.state.value}
          onChange={field.handleChange}
        />
      )}
    </FieldShell>
  );
}

/** A native select for a short fixed list (an enum field). */
export function SelectField<T extends string>({
  label,
  hint,
  required,
  className,
  options,
}: ShellProps & { options: readonly { value: T; label: string }[] }) {
  const field = useFieldContext<T>();
  const error = useFieldError();
  return (
    <FieldShell
      label={label}
      hint={hint}
      required={required}
      className={className}
      error={error}
    >
      {(a11y) => (
        <select
          {...a11y}
          name={field.name}
          className="h-11 w-full rounded-md border border-input bg-transparent px-3 md:h-9"
          value={field.state.value}
          onChange={(e) => field.handleChange(e.target.value as T)}
          onBlur={field.handleBlur}
        >
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      )}
    </FieldShell>
  );
}
