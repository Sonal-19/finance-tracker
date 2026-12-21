import { useSelector } from "@tanstack/react-form";
import { useNavigate } from "@tanstack/react-router";
import { KeyRound, Pencil, Trash2 } from "lucide-react";

import {
  type EditUserFormValues,
  toEditUserPayload,
  zAdminEmail,
  zAdminName,
  zDeleteConfirm,
  zNewPassword,
} from "@/_definitions/admin.z";
import { count } from "@/components/admin/admin-common";
import { ResponsiveSheet } from "@/components/common/responsive-sheet";
import { useAppForm } from "@/components/forms/app-form";
import { useUsernameValidators } from "@/components/forms/username-field";
import {
  type AdminUserDetail,
  useDeleteUser,
  useEditUser,
  useSetUserPassword,
} from "@/hooks/use-admin";
import { useSheetSession } from "@/hooks/use-sheet-session";

type Props = {
  user: AdminUserDetail;
  open: boolean;
  onClose: () => void;
};
type FormProps = Omit<Props, "open">;

export function SetPasswordSheet({ user, open, onClose }: Props) {
  // A fresh form on every opening.
  const { session } = useSheetSession(open);
  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title={`New password for @${user.username}`}
      description="They're signed out of every device and sign in with this one. Share it with them privately."
    >
      <SetPasswordForm key={session} user={user} onClose={onClose} />
    </ResponsiveSheet>
  );
}

function SetPasswordForm({ user, onClose }: FormProps) {
  const save = useSetUserPassword();
  const form = useAppForm({
    defaultValues: { password: "" },
    onSubmit: async ({ value }) => {
      try {
        await save.mutateAsync({ id: user.id, password: value.password });
      } catch {
        return; // the mutation's onError already told the user
      }
      onClose();
    },
  });
  const short = useSelector(form.store, (s) => s.values.password.length < 8);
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
        name="password"
        validators={{ onChange: zNewPassword, onBlur: zNewPassword }}
      >
        {(f) => (
          <f.PasswordField
            label="New password"
            hint="At least 8 characters."
            maxLength={128}
            autoComplete="new-password"
          />
        )}
      </form.AppField>
      <form.AppForm>
        <form.SubmitButton
          size="lg"
          className="w-full"
          disabled={short}
          pending="Saving…"
        >
          <KeyRound /> Set password
        </form.SubmitButton>
      </form.AppForm>
    </form>
  );
}

export function EditUserSheet({ user, open, onClose }: Props) {
  // A fresh form on every opening.
  const { session } = useSheetSession(open);
  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title={`Edit @${user.username}`}
      description="They aren't notified. A username changed here doesn't start their 30-day wait."
    >
      <EditUserForm key={session} user={user} onClose={onClose} />
    </ResponsiveSheet>
  );
}

function EditUserForm({ user, onClose }: FormProps) {
  const edit = useEditUser();
  const usernameValidators = useUsernameValidators(user.username);
  const was: EditUserFormValues = {
    name: user.name,
    email: user.email,
    username: user.username,
  };
  const form = useAppForm({
    defaultValues: was,
    onSubmit: async ({ value }) => {
      try {
        await edit.mutateAsync({
          id: user.id,
          ...toEditUserPayload(value, was),
        });
      } catch {
        return; // the mutation's onError already told the user
      }
      onClose();
    },
  });
  const ready = useSelector(
    form.store,
    (s) =>
      zAdminName.safeParse(s.values.name).success &&
      zAdminEmail.safeParse(s.values.email).success &&
      !!s.values.username,
  );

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
          <f.TextField label="Full name" maxLength={80} autoComplete="off" />
        )}
      </form.AppField>
      <form.AppField name="username" validators={usernameValidators}>
        {(f) => <f.UsernameField current={user.username} />}
      </form.AppField>
      <form.AppField name="email" validators={{ onBlur: zAdminEmail }}>
        {(f) => (
          <f.TextField
            label="Email"
            type="email"
            maxLength={254}
            autoComplete="off"
          />
        )}
      </form.AppField>
      <form.AppForm>
        <form.SubmitButton
          size="lg"
          className="w-full"
          disabled={!ready}
          pending="Saving…"
        >
          <Pencil /> Save changes
        </form.SubmitButton>
      </form.AppForm>
    </form>
  );
}

export function DeleteUserSheet({ user, open, onClose }: Props) {
  // A fresh form on every opening.
  const { session } = useSheetSession(open);
  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title={`Delete @${user.username}?`}
      description={`This permanently deletes the account and all its data: ${count(user.counts.transactions)} transactions, ${count(user.counts.splits)} splits, ${count(user.counts.attachments)} files. It can't be undone.`}
    >
      <DeleteUserForm key={session} user={user} onClose={onClose} />
    </ResponsiveSheet>
  );
}

function DeleteUserForm({ user, onClose }: FormProps) {
  const remove = useDeleteUser();
  const navigate = useNavigate();
  const zConfirm = zDeleteConfirm(user.username);
  const form = useAppForm({
    defaultValues: { confirm: "" },
    onSubmit: async ({ value }) => {
      try {
        // Sent as typed, like before; the API compares it too.
        await remove.mutateAsync({ id: user.id, confirm: value.confirm });
      } catch {
        return; // the mutation's onError already told the user
      }
      onClose();
      navigate({ to: "/admin/users", replace: true });
    },
  });
  const matches = useSelector(
    form.store,
    (s) => zConfirm.safeParse(s.values.confirm).success,
  );

  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        form.handleSubmit();
      }}
    >
      <form.AppField name="confirm" validators={{ onSubmit: zConfirm }}>
        {(f) => (
          <f.TextField
            label={`Type ${user.username} to confirm`}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={40}
            placeholder={user.username}
          />
        )}
      </form.AppField>
      <form.AppForm>
        <form.SubmitButton
          variant="destructive"
          size="lg"
          className="w-full"
          disabled={!matches}
          pending="Deleting…"
        >
          <Trash2 /> Delete account
        </form.SubmitButton>
      </form.AppForm>
    </form>
  );
}
