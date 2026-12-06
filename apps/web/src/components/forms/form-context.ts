import { createFormHookContexts } from "@tanstack/react-form";
import { firstError } from "@/_definitions/form-fields.z";

// The contexts every field component reads. Kept apart from app-form.tsx so
// field files and the hook import them without a cycle.
export const { fieldContext, formContext, useFieldContext, useFormContext } =
  createFormHookContexts();

/** The field's first error, once the user has touched it (submitting
 * touches every field). */
export function useFieldError() {
  const field = useFieldContext<unknown>();
  const { isTouched, errors } = field.state.meta;
  return isTouched ? firstError(errors) : null;
}
