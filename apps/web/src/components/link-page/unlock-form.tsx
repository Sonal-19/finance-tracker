import { useSelector } from "@tanstack/react-form";
import { Lock } from "lucide-react";
import { useState } from "react";

import { zUnlockPassword } from "@/_definitions/public-share.z";
import { useAppForm } from "@/components/forms/app-form";

/** The password step of a protected share link. Lazy: see `PublicPage`. */
export function UnlockForm({
  ownerName,
  onUnlock,
}: {
  ownerName: string;
  /** Rejects with the API's message on a wrong password. */
  onUnlock: (password: string) => Promise<unknown>;
}) {
  const [error, setError] = useState<string | null>(null);
  const form = useAppForm({
    defaultValues: { password: "" },
    onSubmit: async ({ value }) => {
      setError(null);
      try {
        await onUnlock(value.password);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Couldn't open the page");
      }
    },
  });
  const empty = useSelector(form.store, (s) => !s.values.password);

  return (
    <form
      noValidate
      className="mx-auto mt-10 max-w-sm space-y-4 rounded-3xl border bg-card p-6"
      onSubmit={(e) => {
        e.preventDefault();
        form.handleSubmit();
      }}
    >
      <span className="grid size-12 place-items-center rounded-2xl bg-accent text-accent-foreground">
        <Lock className="size-6" />
      </span>
      <div>
        <h1 className="text-lg font-bold">This page is protected</h1>
        <p className="text-sm text-muted-foreground">
          Enter the password {ownerName} gave you.
        </p>
      </div>
      <form.AppField name="password" validators={{ onSubmit: zUnlockPassword }}>
        {(f) => (
          <f.PasswordField
            label="Password"
            autoFocus
            autoComplete="off"
            maxLength={64}
          />
        )}
      </form.AppField>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <form.AppForm>
        <form.SubmitButton
          size="lg"
          className="w-full"
          disabled={empty}
          pending="Checking…"
        >
          Open
        </form.SubmitButton>
      </form.AppForm>
    </form>
  );
}
