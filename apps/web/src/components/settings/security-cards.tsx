import { useSelector } from "@tanstack/react-form";
import { Link } from "@tanstack/react-router";
import { CheckCircle2 } from "lucide-react";
import { useState } from "react";

import {
  matches,
  zConfirmDelete,
  zCurrentPassword,
  zNewPassword,
} from "@/_definitions/profile.z";
import { SectionCard } from "@/components/app/section-card";
import { ProviderLogo } from "@/components/auth/social-buttons";
import { ResponsiveSheet } from "@/components/common/responsive-sheet";
import { useAppForm } from "@/components/forms/app-form";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/use-auth";
import { useChangePassword, useDeleteAccount } from "@/hooks/use-profile";
import { useSheetSession } from "@/hooks/use-sheet-session";
import {
  PROVIDER_NAMES,
  useSocialAccounts,
  useStartSocial,
} from "@/hooks/use-social";

/** Change password, or how to set one for someone who signed up with Apple
 * or Google. */
export function PasswordCard() {
  const { user } = useAuth();
  if (user?.hasPassword !== false) return <ChangePasswordCard />;
  return (
    <SectionCard title="Password">
      <p className="mb-3 text-sm text-muted-foreground">
        You sign in without a password. If you'd like one too, we'll email you a
        code to set it.
      </p>
      <Button asChild variant="outline">
        <Link to="/forgot-password" search={{ email: user.email }}>
          Set a password
        </Link>
      </Button>
    </SectionCard>
  );
}

/** Other devices are logged out. */
function ChangePasswordCard() {
  const change = useChangePassword();
  const form = useAppForm({
    defaultValues: { current: "", next: "", confirm: "" },
    onSubmit: async ({ value, formApi }) => {
      try {
        await change.mutateAsync({
          currentPassword: value.current,
          newPassword: value.next,
        });
      } catch {
        return; // onError already told the user
      }
      formApi.reset();
    },
  });
  const [ready, same] = useSelector(
    form.store,
    (s) =>
      [
        !!s.values.current && s.values.next.length >= 8,
        !!s.values.confirm && s.values.confirm === s.values.next,
      ] as const,
  );

  return (
    <SectionCard title="Change password">
      <form
        noValidate
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          form.handleSubmit();
        }}
      >
        <form.AppField
          name="current"
          validators={{ onBlur: zCurrentPassword, onSubmit: zCurrentPassword }}
        >
          {(f) => (
            <f.PasswordField
              label="Current password"
              autoComplete="current-password"
            />
          )}
        </form.AppField>
        <div className="grid gap-4 sm:grid-cols-2">
          <form.AppField
            name="next"
            validators={{ onChange: zNewPassword, onBlur: zNewPassword }}
          >
            {(f) => (
              <f.PasswordField
                label="New password"
                hint="At least 8 characters."
                autoComplete="new-password"
                maxLength={128}
              />
            )}
          </form.AppField>
          <form.AppField
            name="confirm"
            validators={{
              onChangeListenTo: ["next"],
              onChange: matches("next"),
              onSubmit: matches("next"),
            }}
          >
            {(f) => (
              <f.PasswordField
                label="Confirm new password"
                autoComplete="new-password"
                maxLength={128}
                status={same && <CheckCircle2 className="text-income" />}
              />
            )}
          </form.AppField>
        </div>
        <p className="text-xs text-muted-foreground">
          Other devices will be logged out.
        </p>
        <form.AppForm>
          <form.SubmitButton disabled={!ready} pending="Updating…">
            Update password
          </form.SubmitButton>
        </form.AppForm>
      </form>
    </SectionCard>
  );
}

/** Delete the account, after the password (or Apple / Google again). */
export function DangerZoneCard() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const { session } = useSheetSession(open);
  return (
    <SectionCard title="Danger zone" className="border-destructive/30">
      <p className="mb-3 text-sm text-muted-foreground">
        Delete your account and all its transactions, budgets and goals
        permanently.
      </p>
      <Button variant="destructive" onClick={() => setOpen(true)}>
        Delete account
      </Button>
      <ResponsiveSheet
        open={open}
        onOpenChange={setOpen}
        title="Delete account permanently?"
        description="All your data will be erased. This cannot be undone."
      >
        {user?.hasPassword === false ? (
          <DeleteWithSocial />
        ) : (
          <DeleteAccountForm key={session} />
        )}
      </ResponsiveSheet>
    </SectionCard>
  );
}

/** No password to ask for: the provider confirms it's them, and /social asks
 * once more before deleting. */
function DeleteWithSocial() {
  const { data: links } = useSocialAccounts();
  const start = useStartSocial();
  return (
    <div className="space-y-2">
      <p className="text-sm text-muted-foreground">First confirm it's you.</p>
      {links?.map(({ provider }) => (
        <Button
          key={provider}
          variant="outline"
          size="lg"
          className="w-full"
          disabled={start.isPending}
          onClick={() => start.mutate({ provider, intent: "delete" })}
        >
          <ProviderLogo provider={provider} />
          Continue with {PROVIDER_NAMES[provider]}
        </Button>
      ))}
    </div>
  );
}

function DeleteAccountForm() {
  const del = useDeleteAccount();
  const form = useAppForm({
    defaultValues: { password: "" },
    onSubmit: async ({ value }) => {
      try {
        await del.mutateAsync({ password: value.password });
      } catch {
        // onError already told the user
      }
    },
  });
  const empty = useSelector(form.store, (s) => !s.values.password);

  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        form.handleSubmit();
      }}
    >
      <form.AppField name="password" validators={{ onSubmit: zConfirmDelete }}>
        {(f) => (
          <f.PasswordField
            label="Confirm with your password"
            autoComplete="current-password"
          />
        )}
      </form.AppField>
      <form.AppForm>
        <form.SubmitButton
          variant="destructive"
          className="w-full"
          disabled={empty}
          pending="Deleting…"
        >
          Delete my account
        </form.SubmitButton>
      </form.AppForm>
    </form>
  );
}
