import { useSelector } from "@tanstack/react-form";

import {
  toProfileUpi,
  zProfileName,
  zProfileUpi,
} from "@/_definitions/profile.z";
import { SectionCard } from "@/components/app/section-card";
import { Field } from "@/components/common/field";
import { useAppForm } from "@/components/forms/app-form";
import { useUsernameValidators } from "@/components/forms/username-field";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/hooks/use-auth";
import { useUpdateProfile } from "@/hooks/use-profile";

import { BlockedUsers } from "./blocked-users";

/** Name (email is shown, not editable). */
export function ProfileCard() {
  const { user } = useAuth();
  const update = useUpdateProfile();
  const form = useAppForm({
    defaultValues: { name: user?.name ?? "" },
    onSubmit: async ({ value }) => {
      try {
        await update.mutateAsync({ name: value.name });
      } catch {
        // the mutation's onError already told the user
      }
    },
  });
  const same = useSelector(
    form.store,
    (s) => s.values.name.trim() === user?.name,
  );

  return (
    <SectionCard title="Profile">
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
          validators={{ onChange: zProfileName, onBlur: zProfileName }}
        >
          {(f) => (
            <f.TextField label="Name" autoComplete="name" maxLength={80} />
          )}
        </form.AppField>
        <Field
          label="Email"
          htmlFor="set-email"
          hint="Email is verified and can't be changed."
        >
          <Input id="set-email" value={user?.email ?? ""} disabled />
        </Field>
        <form.AppForm>
          <form.SubmitButton disabled={same} pending="Saving…">
            Save profile
          </form.SubmitButton>
        </form.AppForm>
      </form>
    </SectionCard>
  );
}

/** @username (checked for availability as you type), whether tagged
 * expenses are added automatically, and who may not tag you. */
export function UsernameCard() {
  const { user } = useAuth();
  const update = useUpdateProfile();
  const validators = useUsernameValidators(user?.username);
  const form = useAppForm({
    defaultValues: { username: user?.username ?? "" },
    onSubmit: async ({ value }) => {
      try {
        await update.mutateAsync({ username: value.username });
      } catch {
        // the mutation's onError already told the user
      }
    },
  });
  const same = useSelector(
    form.store,
    (s) => s.values.username === user?.username,
  );

  return (
    <SectionCard title="Username & tagging">
      <form
        noValidate
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          form.handleSubmit();
        }}
      >
        <form.AppField name="username" validators={validators}>
          {(f) => <f.UsernameField current={user?.username} />}
        </form.AppField>
        <p className="text-xs text-muted-foreground">
          You can change it once every 30 days; your old username is released.
        </p>
        <form.AppForm>
          <form.SubmitButton disabled={same} pending="Saving…">
            Save username
          </form.SubmitButton>
        </form.AppForm>
      </form>
      <label className="mt-5 flex items-start justify-between gap-4 border-t pt-4">
        <span className="text-sm">
          <span className="font-medium">Add tagged expenses automatically</span>
          <span className="block text-muted-foreground">
            When someone tags you on a split, add your share to your expenses.
            Off: it only appears under Split &amp; share → Shared with me.
          </span>
        </span>
        <Switch
          checked={user?.taggedExpenses === "auto"}
          disabled={update.isPending}
          onCheckedChange={(on) =>
            update.mutate({ taggedExpenses: on ? "auto" : "manual" })
          }
        />
      </label>
      <BlockedUsers />
    </SectionCard>
  );
}

/** The UPI ID people see in chats and on split cards, so they can pay the
 * user straight from a UPI app. */
export function UpiCard() {
  const { user } = useAuth();
  const update = useUpdateProfile();
  const form = useAppForm({
    defaultValues: { upiId: user?.upiId ?? "" },
    onSubmit: async ({ value }) => {
      try {
        await update.mutateAsync({ upiId: toProfileUpi(value.upiId) || null });
      } catch {
        // the mutation's onError already told the user
      }
    },
  });
  const same = useSelector(
    form.store,
    (s) => toProfileUpi(s.values.upiId) === (user?.upiId ?? ""),
  );

  return (
    <SectionCard title="UPI ID for getting paid">
      <form
        noValidate
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          form.handleSubmit();
        }}
      >
        <form.AppField
          name="upiId"
          validators={{ onChange: zProfileUpi, onBlur: zProfileUpi }}
        >
          {(f) => (
            <f.TextField
              label="UPI ID"
              hint="People you split with see it in your chat and can pay you with any UPI app. Leave empty to hide it."
              inputMode="email"
              autoCapitalize="none"
              autoComplete="off"
              spellCheck={false}
              placeholder="name@okaxis"
              maxLength={100}
            />
          )}
        </form.AppField>
        <form.AppForm>
          <form.SubmitButton disabled={same} pending="Saving…">
            Save UPI ID
          </form.SubmitButton>
        </form.AppForm>
      </form>
    </SectionCard>
  );
}
