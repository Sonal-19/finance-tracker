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

/**
 * The field's `handleChange`, but typing first clears an error left by its
 * `onBlur` validator: that one only re-runs on the next blur, so without
 * this a field blurred while empty stays invalid (and the submit button
 * disabled) after it's filled in. The `onChange` validator, if any, still
 * checks every keystroke.
 */
export function useFieldChange<T>() {
  const field = useFieldContext<T>();
  return (value: T) => {
    if (field.state.meta.errorMap.onBlur)
      field.setMeta((m) => ({
        ...m,
        errorMap: { ...m.errorMap, onBlur: undefined },
      }));
    field.handleChange(value as never);
  };
}
