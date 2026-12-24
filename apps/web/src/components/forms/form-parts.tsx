import { useSelector } from "@tanstack/react-form";
import { Loader2 } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";

import { firstError } from "@/_definitions/form-fields.z";
import { Button } from "@/components/ui/button";

import { useFormContext } from "./form-context";

export function SubmitButton({
  children,
  pending,
  disabled,
  ...props
}: Omit<ComponentProps<typeof Button>, "type"> & {
  pending?: ReactNode;
}) {
  const form = useFormContext();
  const [canSubmit, isSubmitting] = useSelector(
    form.store,
    (s) => [s.canSubmit, s.isSubmitting] as const,
  );
  return (
    <Button
      {...props}
      type="submit"
      disabled={disabled || !canSubmit || isSubmitting}
      aria-busy={isSubmitting}
    >
      {isSubmitting ? (
        <span className="flex items-center gap-2">
          <Loader2 className="size-4 animate-spin" />
          {pending ?? children}
        </span>
      ) : (
        children
      )}
    </Button>
  );
}

export function FormError() {
  const form = useFormContext();
  const error = useSelector(form.store, (s) => firstError(s.errors));
  if (!error) return null;
  return (
    <p role="alert" className="text-sm text-destructive">
      {error}
    </p>
  );
}
