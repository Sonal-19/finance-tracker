import { useSelector } from "@tanstack/react-form";
import { useQueryClient } from "@tanstack/react-query";
import { Check, Loader2, X } from "lucide-react";
import { useMemo } from "react";

import { zUsername } from "@/_definitions/auth.z";
import { usernameAvailability } from "@/hooks/use-auth-actions";
import { normalizeUsername, USERNAME_MAX } from "@/lib/username";

import { useFieldContext, useFieldError } from "./form-context";
import { TextField } from "./text-fields";

/**
 * Validators for a username field: the local rules on every change, then
 * (debounced) whether it is free. `current` (the user's own name) always
 * passes. Results are cached by TanStack Query, so retyping a name is free.
 */
export function useUsernameValidators(current?: string) {
  const qc = useQueryClient();
  return useMemo(
    () => ({
      onChange: zUsername,
      onChangeAsyncDebounceMs: 350,
      onChangeAsync: async ({ value }: { value: string }) => {
        const name = normalizeUsername(value);
        if (!name || name === current) return undefined;
        try {
          const res = await qc.fetchQuery(usernameAvailability(name));
          return res.available ? undefined : (res.reason ?? "Not available");
        } catch (e) {
          return e instanceof Error ? e.message : "Couldn't check that name";
        }
      },
    }),
    [qc, current],
  );
}

/** "@" + username input showing checking / free / taken. */
export function UsernameField({
  label = "Username",
  current,
}: {
  label?: string;
  current?: string;
}) {
  const field = useFieldContext<string>();
  const error = useFieldError();
  const checking = useSelector(field.store, (s) => s.meta.isValidating);
  const name = normalizeUsername(field.state.value);
  const free = !!name && name !== current && !checking && !error;
  return (
    <TextField
      label={label}
      hint={
        free
          ? "Available"
          : "Letters, numbers and underscores. Friends tag you with it."
      }
      autoComplete="username"
      autoCapitalize="none"
      spellCheck={false}
      maxLength={USERNAME_MAX}
      placeholder="e.g. sonal_verma"
      transform={(v) => v.toLowerCase()}
      icon={<span className="text-sm leading-4">@</span>}
      end={
        checking ? (
          <Loader2 className="size-4 animate-spin text-muted-foreground" />
        ) : error ? (
          <X className="size-4 text-expense" />
        ) : free ? (
          <Check className="size-4 text-income" />
        ) : null
      }
    />
  );
}
