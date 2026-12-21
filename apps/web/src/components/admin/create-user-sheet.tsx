import { UserPlus } from "lucide-react";

import {
  type NewUserFormValues,
  toNewUserPayload,
  zAdminEmail,
  zAdminName,
  zNewPassword,
} from "@/_definitions/admin.z";
import { ResponsiveSheet } from "@/components/common/responsive-sheet";
import { useAppForm } from "@/components/forms/app-form";
import { useUsernameValidators } from "@/components/forms/username-field";
import { useAdminCan, useCreateUser } from "@/hooks/use-admin";
import { useSheetSession } from "@/hooks/use-sheet-session";

/** Create an account someone can sign in to straight away. */
export function CreateUserSheet({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { session } = useSheetSession(open);
  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title="Create user"
      description="They can sign in straight away with this email or username and password."
    >
      <CreateUserForm key={session} onClose={onClose} />
    </ResponsiveSheet>
  );
}

function CreateUserForm({ onClose }: { onClose: () => void }) {
  const create = useCreateUser();
  const { master } = useAdminCan();
  const usernameValidators = useUsernameValidators();
  const form = useAppForm({
    defaultValues: {
      name: "",
      email: "",
      username: "",
      password: "",
      role: "user",
    } as NewUserFormValues,
    onSubmit: async ({ value }) => {
      try {
        await create.mutateAsync(toNewUserPayload(value));
      } catch {
        return; // the mutation's onError already told the user
      }
      onClose();
    },
  });

  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        form.handleSubmit();
      }}
    >
      <form.AppField
        name="name"
        validators={{ onChange: zAdminName, onBlur: zAdminName }}
      >
        {(f) => (
          <f.TextField
            label="Full name"
            maxLength={80}
            autoComplete="off"
            placeholder="e.g. Riya Sharma"
          />
        )}
      </form.AppField>
      <form.AppField name="username" validators={usernameValidators}>
        {(f) => <f.UsernameField />}
      </form.AppField>
      <form.AppField name="email" validators={{ onBlur: zAdminEmail }}>
        {(f) => (
          <f.TextField
            label="Email"
            type="email"
            maxLength={254}
            autoComplete="off"
            placeholder="riya@example.com"
          />
        )}
      </form.AppField>
      <form.AppField
        name="password"
        validators={{ onChange: zNewPassword, onBlur: zNewPassword }}
      >
        {(f) => (
          <f.PasswordField
            label="Password"
            hint="At least 8 characters. Ask them to change it in Settings."
            maxLength={128}
            autoComplete="new-password"
          />
        )}
      </form.AppField>
      {/* Only the master admin makes admins. */}
      {master && (
        <form.AppField name="role">
          {(f) => (
            <f.SegmentedField
              legend="Role"
              showLegend
              options={
                [
                  { value: "user", label: "User" },
                  { value: "admin", label: "Admin" },
                ] as const
              }
            />
          )}
        </form.AppField>
      )}
      <form.Subscribe
        selector={(s) =>
          zAdminName.safeParse(s.values.name).success &&
          zAdminEmail.safeParse(s.values.email).success &&
          zNewPassword.safeParse(s.values.password).success &&
          !!s.values.username
        }
      >
        {(ready) => (
          <form.AppForm>
            <form.SubmitButton
              size="lg"
              className="w-full"
              disabled={!ready}
              pending="Creating…"
            >
              <UserPlus /> Create user
            </form.SubmitButton>
          </form.AppForm>
        )}
      </form.Subscribe>
    </form>
  );
}
