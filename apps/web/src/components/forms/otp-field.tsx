import { OtpInput } from "@/components/common/otp-input";

import { FieldShell, type ShellProps } from "./field-shell";
import { useFieldContext, useFieldError } from "./form-context";

/** The 6-box emailed-code input bound to a string field. */
export function OtpField({
  label,
  hint,
  className,
  autoFocus,
}: ShellProps & { autoFocus?: boolean }) {
  const field = useFieldContext<string>();
  const error = useFieldError();
  return (
    <FieldShell label={label} hint={hint} className={className} error={error}>
      {(a11y) => (
        <div
          className="flex justify-center py-1"
          aria-describedby={a11y["aria-describedby"]}
        >
          <OtpInput
            id={a11y.id}
            value={field.state.value}
            onChange={field.handleChange}
            onBlur={field.handleBlur}
            autoFocus={autoFocus}
          />
        </div>
      )}
    </FieldShell>
  );
}
