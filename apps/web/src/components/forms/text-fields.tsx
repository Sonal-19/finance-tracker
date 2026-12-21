import { Eye, EyeOff } from "lucide-react";
import { type ComponentProps, type ReactNode, useState } from "react";

import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

import { FieldShell, type ShellProps } from "./field-shell";
import { useFieldChange, useFieldContext, useFieldError } from "./form-context";

type InputProps = Omit<
  ComponentProps<typeof Input>,
  "value" | "onChange" | "onBlur" | "name" | "id"
>;

export type TextFieldProps = ShellProps &
  InputProps & {
    /** Normalise input before it is stored (lowercase, digits only…). */
    transform?: (value: string) => string;
    /** Icon inside the input on the left. */
    icon?: ReactNode;
    /** Inside the input on the right (a status icon, a toggle). */
    end?: ReactNode;
    inputClassName?: string;
  };

/** A text input bound to a string field. */
export function TextField({
  label,
  hint,
  required,
  className,
  transform,
  icon,
  end,
  inputClassName,
  ...inputProps
}: TextFieldProps) {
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
      {(a11y) => (
        <div className="relative">
          <Input
            {...inputProps}
            {...a11y}
            name={field.name}
            value={field.state.value}
            onChange={(e) =>
              change(transform ? transform(e.target.value) : e.target.value)
            }
            onBlur={field.handleBlur}
            className={cn(
              "h-11",
              icon && "pl-9",
              end && "pr-11",
              inputClassName,
            )}
          />
          {icon && (
            <span className="pointer-events-none absolute top-3 left-3 text-muted-foreground [&_svg]:size-4">
              {icon}
            </span>
          )}
          {end && (
            <span className="absolute inset-y-0 right-0 grid w-11 place-items-center">
              {end}
            </span>
          )}
        </div>
      )}
    </FieldShell>
  );
}

/** A password input with its own show/hide toggle. `status` sits left of
 * the toggle (e.g. a "matches" tick). */
export function PasswordField({
  status,
  ...props
}: Omit<TextFieldProps, "type" | "end" | "transform"> & {
  status?: ReactNode;
}) {
  const [show, setShow] = useState(false);
  return (
    <TextField
      {...props}
      type={show ? "text" : "password"}
      inputClassName={cn(status && "pr-20", props.inputClassName)}
      end={
        <>
          {status && (
            <span className="pointer-events-none absolute right-11 [&_svg]:size-4">
              {status}
            </span>
          )}
          <button
            type="button"
            onClick={() => setShow((s) => !s)}
            className="grid size-full place-items-center text-muted-foreground"
            aria-label={show ? "Hide password" : "Show password"}
            aria-pressed={show}
            tabIndex={-1}
          >
            {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        </>
      }
    />
  );
}

/** A multi-line text field. */
export function TextareaField({
  label,
  hint,
  required,
  className,
  ...props
}: ShellProps &
  Omit<
    ComponentProps<typeof Textarea>,
    "value" | "onChange" | "onBlur" | "name" | "id"
  >) {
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
      {(a11y) => (
        <Textarea
          {...props}
          {...a11y}
          name={field.name}
          value={field.state.value}
          onChange={(e) => change(e.target.value)}
          onBlur={field.handleBlur}
        />
      )}
    </FieldShell>
  );
}
