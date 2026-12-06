import { useSelector } from "@tanstack/react-form";
import { toast } from "sonner";
import {
  isPersonShareReady,
  type PersonShareFormValues,
  toPersonSharePayload,
  zPayeeName,
  zPersonShareDate,
  zShareMessage,
  zSharePassword,
  zUpiId,
} from "@/_definitions/person-share.z";
import { ResponsiveSheet } from "@/components/common/responsive-sheet";
import { useAppForm } from "@/components/forms/app-form";
import { type PersonShare, useSavePersonShare } from "@/hooks/use-person-shares";
import { useSheetSession } from "@/hooks/use-sheet-session";
import { todayStr } from "@/lib/format";
import { copyPersonLink } from "./person-link-utils";

type Props = {
  personId: number;
  first: string;
  editing: PersonShare | null;
  /** UPI details of an earlier link, to start a new one with. */
  lastUpi?: { upiId: string | null; payeeName: string | null };
  onClose: () => void;
};

/** Create / edit a person's public link. */
export function PersonLinkSheet({
  open,
  ...props
}: Props & { open: boolean }) {
  const { session } = useSheetSession(open);
  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={(o) => !o && props.onClose()}
      title={props.editing ? "Edit link" : `Share with ${props.first}`}
      description={`${props.first} sees every bill you split with them, payments both ways and what's left. No account needed, and they can't change anything.`}
    >
      <PersonLinkForm
        key={`${session}:${props.editing?.id ?? "new"}`}
        {...props}
      />
    </ResponsiveSheet>
  );
}

function PersonLinkForm({
  personId,
  first,
  editing,
  lastUpi,
  onClose,
}: Props) {
  const save = useSavePersonShare();
  const form = useAppForm({
    defaultValues: {
      message: editing?.message ?? "",
      expiresOn: editing?.expiresOn ?? "",
      password: "",
      removePassword: false,
      upiId: (editing ? editing.upiId : lastUpi?.upiId) ?? "",
      payeeName: (editing ? editing.payeeName : lastUpi?.payeeName) ?? "",
      payButton: editing?.payButton === "shown",
      showOthers: (editing?.participants ?? "shown") === "shown",
    } as PersonShareFormValues,
    onSubmit: async ({ value }) => {
      if (!isPersonShareReady(value)) return;
      let saved: Awaited<ReturnType<typeof save.mutateAsync>>;
      try {
        saved = await save.mutateAsync({
          id: editing?.id,
          personId,
          ...toPersonSharePayload(value),
        });
      } catch {
        return; // the mutation's onError already told the user
      }
      onClose();
      if (editing) toast.success(saved.message);
      else copyPersonLink(saved.data.token);
    },
  });
  const removePassword = useSelector(
    form.store,
    (s) => s.values.removePassword,
  );
  const ready = useSelector(form.store, (s) => isPersonShareReady(s.values));
  const hasPassword = editing?.protection === "password";

  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        form.handleSubmit();
      }}
    >
      <form.AppField name="message" validators={{ onChange: zShareMessage }}>
        {(f) => (
          <f.TextField
            label="Message (optional)"
            hint="Shown at the top of their page."
            maxLength={300}
            placeholder="e.g. Goa trip — settle when you can 🙂"
          />
        )}
      </form.AppField>

      <form.AppField name="expiresOn" validators={{ onBlur: zPersonShareDate }}>
        {(f) => (
          <f.DateField
            label="Link expires on"
            hint="Empty = until you delete it."
            min={todayStr()}
          />
        )}
      </form.AppField>

      <form.AppField name="password" validators={{ onChange: zSharePassword }}>
        {(f) => (
          <f.PasswordField
            label={hasPassword ? "Change password" : "Password (optional)"}
            hint={
              hasPassword
                ? "Leave empty to keep the current password."
                : "They will be asked for it once per device."
            }
            autoComplete="new-password"
            maxLength={64}
            disabled={removePassword}
          />
        )}
      </form.AppField>
      {hasPassword && (
        <form.AppField name="removePassword">
          {(f) => (
            <f.SwitchField
              label="Remove the password"
              className=""
              onToggle={() =>
                form.setFieldValue("password", "", { dontValidate: true })
              }
            />
          )}
        </form.AppField>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <form.AppField
          name="upiId"
          validators={{ onChange: zUpiId, onBlur: zUpiId }}
        >
          {(f) => (
            <f.TextField
              label="Your UPI ID (optional)"
              hint="Shown as a QR code for what they owe you."
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              placeholder="name@bank"
            />
          )}
        </form.AppField>
        <form.AppField name="payeeName" validators={{ onChange: zPayeeName }}>
          {(f) => (
            <f.TextField
              label="Name on UPI"
              hint="Empty = your name."
              maxLength={60}
            />
          )}
        </form.AppField>
      </div>

      <form.AppField name="showOthers">
        {(f) => (
          <f.SwitchField
            label="Show who else was on each bill"
            hint={`Off = ${first} only sees the bill's total and their own share.`}
            className="rounded-xl border p-3"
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
          {editing ? "Save changes" : "Create link & copy"}
        </form.SubmitButton>
      </form.AppForm>
    </form>
  );
}
