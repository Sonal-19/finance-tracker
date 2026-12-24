import { useSelector } from "@tanstack/react-form";
import { AtSign } from "lucide-react";

import {
  isPersonReady,
  type PersonFormValues,
  toTagUsername,
  zPersonEmail,
  zPersonName,
  zPersonPhone,
  zTagUsername,
} from "@/_definitions/people.z";
import { ResponsiveSheet } from "@/components/common/responsive-sheet";
import { useAppForm } from "@/components/forms/app-form";
import { useSheetSession } from "@/hooks/use-sheet-session";
import type { SplitMode } from "@/hooks/use-split-answers";
import {
  type PersonInput,
  useLinkPerson,
  useSavePerson,
} from "@/hooks/use-splits";
import { RELATIONS } from "@/lib/split";

export type EditablePerson = Omit<PersonInput, "splitMode"> & {
  id?: number;
  /** Set = on the app: the form also asks how their bills are handled. */
  linkedUserId?: number | null;
  splitMode?: SplitMode | null;
};

const SPLIT_MODES = [
  {
    value: "trusted",
    label: "Trusted: add automatically",
    hint: "Counts in your totals and expenses at once. Dispute it if it's wrong.",
  },
  {
    value: "agree",
    label: "Agree first",
    hint: "Counts in nothing until you agree. You can dispute it instead.",
  },
] as const;

type Props = {
  onClose: () => void;
  onSaved?: (person: { id: number; name: string }) => void;
};

/** Add / edit someone you split money with (friend, office, family, anyone). */
export function PersonSheet({
  value,
  ...props
}: Props & { value: EditablePerson | null }) {
  const { open, shown, session } = useSheetSession(value);
  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={(o) => !o && props.onClose()}
      title={shown?.id ? "Edit person" : "Add person"}
      description="Friends, office colleagues, cousins and relatives — anyone you share costs with."
    >
      {shown && (
        <>
          {!shown.id && <TagForm key={`tag${session}`} {...props} />}
          <PersonForm key={session} value={shown} {...props} />
        </>
      )}
    </ResponsiveSheet>
  );
}

/** Someone already on the app: add them by @username. */
function TagForm({ onClose, onSaved }: Props) {
  const link = useLinkPerson();
  const form = useAppForm({
    defaultValues: { username: "", splitMode: null as SplitMode | null },
    onSubmit: async ({ value }) => {
      let saved: Awaited<ReturnType<typeof link.mutateAsync>>;
      try {
        saved = await link.mutateAsync({
          username: toTagUsername(value.username),
          splitMode: value.splitMode ?? undefined,
        });
      } catch {
        return; // the mutation's onError already told the user
      }
      if (saved.data) onSaved?.({ id: saved.data.id, name: saved.data.name });
      onClose();
    },
  });
  const empty = useSelector(form.store, (s) => !s.values.username.trim());

  return (
    <form
      noValidate
      className="mb-5 space-y-2 rounded-xl border bg-muted/40 p-3"
      onSubmit={(e) => {
        e.preventDefault();
        form.handleSubmit();
      }}
    >
      <div className="flex items-start gap-2">
        <form.AppField name="username" validators={{ onBlur: zTagUsername }}>
          {(f) => (
            <f.TextField
              label="Already on the app? Tag by username"
              className="flex-1"
              icon={<AtSign />}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              maxLength={21}
              placeholder="username"
            />
          )}
        </form.AppField>
        <form.AppForm>
          <form.SubmitButton
            className="mt-5.5 h-11"
            disabled={empty}
            pending="Tag"
          >
            Tag
          </form.SubmitButton>
        </form.AppForm>
      </div>
      {!empty && (
        <form.AppField name="splitMode">
          {(f) => (
            <f.OptionCardsField
              legend="When they add a bill"
              options={SPLIT_MODES}
            />
          )}
        </form.AppField>
      )}
      <p className="text-xs text-muted-foreground">
        They'll see the split under “Shared with me”. Or add someone without an
        account below.
      </p>
    </form>
  );
}

function PersonForm({
  value,
  onClose,
  onSaved,
}: Props & { value: EditablePerson }) {
  const save = useSavePerson();
  const form = useAppForm({
    defaultValues: {
      name: value.name,
      phone: value.phone ?? "",
      email: value.email ?? "",
      relation: value.relation,
      splitMode: value.splitMode ?? null,
    } as PersonFormValues,
    onSubmit: async ({ value: v }) => {
      if (!isPersonReady(v)) return;
      let saved: Awaited<ReturnType<typeof save.mutateAsync>>;
      try {
        // Same body as before: phone and email go as typed ("" = none).
        saved = await save.mutateAsync({
          id: value.id,
          ...v,
          splitMode: (value.linkedUserId && v.splitMode) || undefined,
        });
      } catch {
        return; // the mutation's onError already told the user
      }
      if (saved.data) onSaved?.({ id: saved.data.id, name: saved.data.name });
      onClose();
    },
  });
  const ready = useSelector(form.store, (s) => isPersonReady(s.values));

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
        validators={{ onChange: zPersonName, onBlur: zPersonName }}
      >
        {(f) => (
          <f.TextField
            label="Name"
            maxLength={60}
            autoFocus
            placeholder="e.g. Rahul Sharma"
          />
        )}
      </form.AppField>
      <form.AppField name="relation">
        {(f) => <f.ChoiceGridField legend="Who is this?" options={RELATIONS} />}
      </form.AppField>
      {value.linkedUserId && (
        <form.AppField name="splitMode">
          {(f) => (
            <f.OptionCardsField
              legend={`When ${value.name.split(" ")[0]} adds a bill`}
              options={SPLIT_MODES}
            />
          )}
        </form.AppField>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <form.AppField name="phone" validators={{ onChange: zPersonPhone }}>
          {(f) => (
            <f.TextField
              label="Phone (optional)"
              hint="Used for WhatsApp reminders."
              type="tel"
              inputMode="tel"
              maxLength={20}
              placeholder="98765 43210"
            />
          )}
        </form.AppField>
        <form.AppField name="email" validators={{ onBlur: zPersonEmail }}>
          {(f) => (
            <f.TextField
              label="Email (optional)"
              type="email"
              maxLength={254}
            />
          )}
        </form.AppField>
      </div>
      <form.AppForm>
        <form.SubmitButton
          size="lg"
          className="w-full"
          disabled={!ready}
          pending="Saving…"
        >
          {value.id ? "Save" : "Add person"}
        </form.SubmitButton>
      </form.AppForm>
    </form>
  );
}
