import { useSelector } from "@tanstack/react-form";
import { toast } from "sonner";

import {
  BAD_PERIOD,
  isShareReady,
  type ShareFormValues,
  toSharePayload,
  zPayeeName,
  zShareDate,
  zShareMessage,
  zSharePassword,
  zShareTitle,
  zUpiId,
} from "@/_definitions/share.z";
import { ResponsiveSheet } from "@/components/common/responsive-sheet";
import { useAppForm } from "@/components/forms/app-form";
import { type Share, useSaveShare } from "@/hooks/use-shares";
import { useSheetSession } from "@/hooks/use-sheet-session";
import { todayStr } from "@/lib/format";

import { copyLink } from "./share-utils";

type Props = {
  bookId: number;
  bookName: string;
  editing: Share | null;
  /** UPI details of the user's latest link, to start a new one with. */
  lastUpi?: { upiId: string | null; payeeName: string | null };
  onClose: () => void;
};

/** Create / edit a book's public link. */
export function ShareLinkSheet({ open, ...props }: Props & { open: boolean }) {
  const { session } = useSheetSession(open);
  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={(o) => !o && props.onClose()}
      title={props.editing ? "Edit link" : "Share this book"}
      description="Anyone with the link can see this book's entries. They can't change anything."
    >
      <ShareLinkForm
        key={`${session}:${props.editing?.id ?? "new"}`}
        {...props}
      />
    </ResponsiveSheet>
  );
}

function ShareLinkForm({ bookId, bookName, editing, lastUpi, onClose }: Props) {
  const save = useSaveShare();
  const form = useAppForm({
    defaultValues: {
      title: editing?.title ?? "",
      message: editing?.message ?? "",
      fromDate: editing?.fromDate ?? "",
      toDate: editing?.toDate ?? "",
      expiresOn: editing?.expiresOn ?? "",
      password: "",
      removePassword: false,
      upiId: (editing ? editing.upiId : lastUpi?.upiId) ?? "",
      payeeName: (editing ? editing.payeeName : lastUpi?.payeeName) ?? "",
      showFiles: editing?.attachments === "shown",
      payButton: editing?.payButton === "shown",
    } as ShareFormValues,
    onSubmit: async ({ value }) => {
      if (!isShareReady(value)) return;
      let saved: Awaited<ReturnType<typeof save.mutateAsync>>;
      try {
        saved = await save.mutateAsync({
          id: editing?.id,
          bookId,
          ...toSharePayload(value),
        });
      } catch {
        return; // the mutation's onError already told the user
      }
      onClose();
      if (editing) toast.success(saved.message);
      else copyLink(saved.data.token);
    },
  });
  const [fromDate, toDate, removePassword] = useSelector(
    form.store,
    (s) =>
      [s.values.fromDate, s.values.toDate, s.values.removePassword] as const,
  );
  const ready = useSelector(form.store, (s) => isShareReady(s.values));
  const periodOk = !fromDate || !toDate || toDate >= fromDate;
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
      <form.AppField name="title" validators={{ onChange: zShareTitle }}>
        {(f) => (
          <f.TextField
            label="Title (optional)"
            hint="Shown instead of the book's name. Empty = the book's name."
            maxLength={80}
            placeholder={bookName}
          />
        )}
      </form.AppField>
      <form.AppField name="message" validators={{ onChange: zShareMessage }}>
        {(f) => (
          <f.TextField
            label="Message (optional)"
            hint="Shown at the top of the page."
            maxLength={300}
            placeholder="e.g. Office expenses for September"
          />
        )}
      </form.AppField>

      <div className="space-y-1.5">
        <div className="grid grid-cols-2 gap-4">
          <form.AppField name="fromDate" validators={{ onBlur: zShareDate }}>
            {(f) => (
              <f.DateField label="Entries from" max={toDate || undefined} />
            )}
          </form.AppField>
          <form.AppField name="toDate" validators={{ onBlur: zShareDate }}>
            {(f) => (
              <f.DateField label="Entries to" min={fromDate || undefined} />
            )}
          </form.AppField>
        </div>
        <p
          role={periodOk ? undefined : "alert"}
          className={
            periodOk
              ? "text-xs text-muted-foreground"
              : "text-xs text-destructive"
          }
        >
          {periodOk
            ? "Leave both empty to share the whole book. Payments received after the end date still count."
            : BAD_PERIOD}
        </p>
      </div>

      <form.AppField name="expiresOn" validators={{ onBlur: zShareDate }}>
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
              hint="Shown as a QR code so they can pay you."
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

      <form.AppField name="showFiles">
        {(f) => (
          <f.SwitchField
            label="Show attached bills"
            hint="Shows a small preview of each photo and lets them open the PDFs."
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
