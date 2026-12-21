import { formatDistanceToNow } from "date-fns";
import { Fingerprint, Plus, Trash2 } from "lucide-react";
import { useState } from "react";

import { zPasskeyTitle } from "@/_definitions/profile.z";
import { SectionCard } from "@/components/app/section-card";
import { confirm } from "@/components/common/confirm-dialog";
import { ResponsiveSheet } from "@/components/common/responsive-sheet";
import { Spinner } from "@/components/common/states";
import { useAppForm } from "@/components/forms/app-form";
import { Button } from "@/components/ui/button";
import {
  isPasskeySupported,
  type Passkey,
  useAddPasskey,
  usePasskeys,
  useRemovePasskey,
} from "@/hooks/use-passkeys";
import { useSheetSession } from "@/hooks/use-sheet-session";

const ago = (d: string | Date) =>
  formatDistanceToNow(new Date(d), { addSuffix: true });

/** Settings section: list, add and remove the user's own passkeys. */
export function PasskeysCard() {
  const { data, isLoading } = usePasskeys();
  const remove = useRemovePasskey();
  const [addOpen, setAddOpen] = useState(false);

  const passkeys = data?.passkeys ?? [];
  const atCap = !!data && data.max > 0 && passkeys.length >= data.max;
  const supported = isPasskeySupported();
  const blocked = !data?.enabled
    ? "Passkeys are turned off right now. You can still remove existing ones."
    : !supported
      ? "This browser doesn't support passkeys."
      : atCap
        ? `You've reached the limit of ${data.max} passkey${data.max === 1 ? "" : "s"}.`
        : null;

  const onRemove = async (p: Passkey) => {
    const yes = await confirm({
      title: `Remove "${p.title}"?`,
      description:
        "You won't be able to sign in with it any more. Also delete it from your device or password manager.",
      confirmText: "Remove",
      destructive: true,
    });
    if (yes) remove.mutate(p.id);
  };

  return (
    <SectionCard
      title="Passkeys"
      action={
        <Button
          size="sm"
          variant="outline"
          disabled={isLoading || !!blocked}
          onClick={() => setAddOpen(true)}
        >
          <Plus /> Add passkey
        </Button>
      }
    >
      <p className="mb-3 text-sm text-muted-foreground">
        Sign in with your fingerprint, face or screen lock instead of your
        password.
      </p>
      {isLoading ? (
        <Spinner />
      ) : passkeys.length === 0 ? (
        <p className="rounded-xl border border-dashed p-4 text-center text-sm text-muted-foreground">
          No passkeys yet.
        </p>
      ) : (
        <ul className="divide-y rounded-xl border">
          {passkeys.map((p) => (
            <li key={p.id} className="flex items-center gap-3 px-3 py-2.5">
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-accent text-accent-foreground">
                <Fingerprint className="size-4.5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{p.title}</p>
                <p className="truncate text-xs text-muted-foreground">
                  Added {ago(p.createdAt)} ·{" "}
                  {p.lastUsedAt
                    ? `last used ${ago(p.lastUsedAt)}`
                    : "not used yet"}
                </p>
              </div>
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Remove ${p.title}`}
                disabled={remove.isPending}
                onClick={() => onRemove(p)}
              >
                <Trash2 className="text-destructive" />
              </Button>
            </li>
          ))}
        </ul>
      )}
      {!isLoading && blocked && (
        <p className="mt-3 text-xs text-muted-foreground">{blocked}</p>
      )}
      <AddPasskeySheet open={addOpen} onOpenChange={setAddOpen} />
    </SectionCard>
  );
}

function AddPasskeySheet({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const { session } = useSheetSession(open);
  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Add a passkey"
      description="Your device will ask for your fingerprint, face or screen lock."
    >
      <AddPasskeyForm key={session} onDone={() => onOpenChange(false)} />
    </ResponsiveSheet>
  );
}

function AddPasskeyForm({ onDone }: { onDone: () => void }) {
  const add = useAddPasskey();
  const form = useAppForm({
    defaultValues: { title: "" },
    onSubmit: async ({ value }) => {
      try {
        await add.mutateAsync(value.title);
      } catch {
        return; // the mutation's onError already told the user
      }
      onDone();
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
      <form.AppField name="title" validators={{ onChange: zPasskeyTitle }}>
        {(f) => (
          <f.TextField
            label="Name"
            hint="Optional. Helps you tell your passkeys apart."
            maxLength={60}
            placeholder="e.g. MacBook Touch ID"
          />
        )}
      </form.AppField>
      <form.AppForm>
        <form.SubmitButton
          className="w-full"
          pending="Waiting for your device…"
        >
          <Fingerprint /> Continue
        </form.SubmitButton>
      </form.AppForm>
    </form>
  );
}
