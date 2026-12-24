import { type ComponentProps, type ReactNode, useId } from "react";

import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

import { FieldShell, type ShellProps } from "./field-shell";
import { useFieldChange, useFieldContext, useFieldError } from "./form-context";

const POSITIVE = /^\d{0,10}(\.\d{0,2})?$/;
const SIGNED = /^-?\d{0,10}(\.\d{0,2})?$/;

function useAmountChange(negative?: boolean) {
  const change = useFieldChange<string>();
  return (raw: string) => {
    const v = raw.replace(negative ? /[^\d.-]/g : /[^\d.]/g, "");
    if ((negative ? SIGNED : POSITIVE).test(v)) change(v);
  };
}

type InputProps = Omit<
  ComponentProps<typeof Input>,
  "value" | "onChange" | "onBlur" | "name" | "id" | "inputMode"
>;

export function AmountField({
  label,
  hint,
  required,
  className,
  negative,
  inputClassName,
  ...inputProps
}: ShellProps & InputProps & { negative?: boolean; inputClassName?: string }) {
  const field = useFieldContext<string>();
  const error = useFieldError();
  const onChange = useAmountChange(negative);
  return (
    <FieldShell
      label={label}
      hint={hint}
      required={required}
      className={className}
      error={error}
    >
      {(a11y) => (
        <Input
          {...inputProps}
          {...a11y}
          name={field.name}
          inputMode="decimal"
          className={inputClassName}
          value={field.state.value}
          onChange={(e) => onChange(e.target.value)}
          onBlur={field.handleBlur}
        />
      )}
    </FieldShell>
  );
}

export function BigAmountField({
  label,
  prefix,
  end,
  className,
  inputClassName,
  placeholder = "0",
  autoFocus,
}: {
  label: string;
  prefix: ReactNode;
  end?: ReactNode;
  className?: string;
  inputClassName?: string;
  placeholder?: string;
  autoFocus?: boolean;
}) {
  const field = useFieldContext<string>();
  const error = useFieldError();
  const onChange = useAmountChange();
  const msgId = `${useId()}-msg`;
  return (
    <div className="space-y-1.5">
      <div
        className={cn(
          "flex items-center gap-2 rounded-2xl border-2 px-4 py-2 transition-colors focus-within:border-ring",
          error && "border-destructive/60",
          className,
        )}
      >
        {prefix}
        <input
          aria-label={label}
          aria-invalid={!!error}
          aria-describedby={error ? msgId : undefined}
          name={field.name}
          inputMode="decimal"
          placeholder={placeholder}
          autoFocus={autoFocus}
          className={cn(
            "tabular min-w-0 flex-1 bg-transparent py-1 font-bold outline-none",
            inputClassName,
          )}
          value={field.state.value}
          onChange={(e) => onChange(e.target.value)}
          onBlur={field.handleBlur}
        />
        {end}
      </div>
      {error && (
        <p id={msgId} role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
