import { createFormHookContexts } from "@tanstack/react-form";

import { firstError } from "@/_definitions/form-fields.z";

export const { fieldContext, formContext, useFieldContext, useFormContext } =
  createFormHookContexts();

export function useFieldError() {
  const field = useFieldContext<unknown>();
  const { isTouched, errors } = field.state.meta;
  return isTouched ? firstError(errors) : null;
}

// `onBlur` validators only re-run on the next blur, so typing has to clear their error.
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
