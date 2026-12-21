import { type ReactNode, useId } from "react";

import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

export type ShellProps = {
  label: ReactNode;
  hint?: ReactNode;
  required?: boolean;
  className?: string;
};

/**
 * Label, control and the hint-or-error line under it, wired for screen
 * readers: the control gets `id`, `aria-invalid` and `aria-describedby`
 * from `children(ids)`. The error replaces the hint while there is one.
 */
export function FieldShell({
  label,
  hint,
  required,
  className,
  error,
  children,
}: ShellProps & {
  error: string | null;
  children: (a11y: {
    id: string;
    "aria-invalid": boolean;
    "aria-describedby": string | undefined;
  }) => ReactNode;
}) {
  const id = useId();
  const msgId = `${id}-msg`;
  return (
    // min-w-0 lets fields shrink inside grid/flex rows instead of overflowing.
    <div className={cn("min-w-0 space-y-1.5", className)}>
      <Label htmlFor={id} className="text-sm font-medium">
        {label}
        {required && <span className="text-primary"> *</span>}
      </Label>
      {children({
        id,
        "aria-invalid": !!error,
        "aria-describedby": error || hint ? msgId : undefined,
      })}
      {error ? (
        <p id={msgId} role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : (
        hint && (
          <div id={msgId} className="text-xs text-muted-foreground">
            {hint}
          </div>
        )
      )}
    </div>
  );
}
