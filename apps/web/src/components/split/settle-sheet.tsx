import { CURRENCY_SYMBOL } from "$/lib/utils/currency";
import { useSelector } from "@tanstack/react-form";
import { ImagePlus, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import {
  isSettleReady,
  type SettleFormValues,
  toSettlementPayload,
  zSettleAmount,
  zSettleDate,
  zSettleNote,
} from "@/_definitions/settlement.z";
import { ResponsiveSheet } from "@/components/common/responsive-sheet";
import { useAppForm } from "@/components/forms/app-form";
import { Button } from "@/components/ui/button";
import { MAX_ATTACHMENT_BYTES } from "@/hooks/use-attachments";
import { useAddSettlement, usePeople } from "@/hooks/use-splits";
import { formatAmount, fromAmount, todayStr } from "@/lib/format";

export type SettleTarget = {
  personId: number;
  name: string;
  /** Current net balance: > 0 they owe you, < 0 you owe them. */
  net: number;
  groupId?: number | null;
};

/** Record money received from / paid to someone (full or partial). */
export function SettleSheet({
  value,
  onClose,
}: {
  value: SettleTarget | null;
  onClose: () => void;
}) {
  // The last target stays on screen while the sheet animates closed; each
  // new target gets a fresh form.
  const [shown, setShown] = useState(value);
  const [session, setSession] = useState(0);
  if (value && value !== shown) {
    setShown(value);
    setSession((s) => s + 1);
  }
  const first = shown?.name.split(" ")[0] ?? "";

  return (
    <ResponsiveSheet
      open={!!value}
      onOpenChange={(o) => !o && onClose()}
      title={`Settle up with ${first}`}
      description={
        shown && Math.abs(shown.net) > 0.005
          ? shown.net > 0
            ? `${first} owes you ${formatAmount(shown.net)}`
            : `You owe ${first} ${formatAmount(-shown.net)}`
          : "You're all settled up"
      }
    >
      {shown && (
        <SettleForm
          key={session}
          target={shown}
          first={first}
          onClose={onClose}
        />
      )}
    </ResponsiveSheet>
  );
}

function SettleForm({
  target,
  first,
  onClose,
}: {
  target: SettleTarget;
  first: string;
  onClose: () => void;
}) {
  const add = useAddSettlement();
  const [shot, setShot] = useState<File | null>(null);
  const form = useAppForm({
    defaultValues: {
      direction: target.net < 0 ? "paid" : "received",
      amount:
        Math.abs(target.net) > 0
          ? String(fromAmount(Math.abs(target.net)))
          : "",
      date: todayStr(),
      note: "",
    } as SettleFormValues,
    onSubmit: async ({ value }) => {
      try {
        await add.mutateAsync({
          ...toSettlementPayload(value, target),
          files: shot ? [shot] : [],
        });
      } catch {
        return; // the mutation's onError already told the user
      }
      onClose();
    },
  });
  const { data: people = [] } = usePeople();
  const linked = !!people.find((p) => p.id === target.personId)?.linkedUserId;
  const asks = useSelector(
    form.store,
    (s) => linked && s.values.direction === "paid",
  );
  const ready = useSelector(form.store, (s) => isSettleReady(s.values));

  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        form.handleSubmit();
      }}
    >
      <form.AppField name="direction">
        {(f) => (
          <f.SegmentedField
            legend="Direction"
            options={
              [
                { value: "received", label: `${first} paid me` },
                { value: "paid", label: `I paid ${first}` },
              ] as const
            }
          />
        )}
      </form.AppField>
      <form.AppField
        name="amount"
        validators={{ onChange: zSettleAmount, onBlur: zSettleAmount }}
      >
        {(f) => (
          <f.AmountField
            label={`Amount (${CURRENCY_SYMBOL})`}
            hint="Partial payments are fine."
            inputClassName="text-lg font-semibold"
          />
        )}
      </form.AppField>
      <form.AppField
        name="date"
        validators={{ onChange: zSettleDate, onBlur: zSettleDate }}
      >
        {(f) => <f.DateField label="Date" />}
      </form.AppField>
      <form.AppField name="note" validators={{ onChange: zSettleNote }}>
        {(f) => (
          <f.TextField
            label="Note (optional)"
            maxLength={200}
            placeholder="e.g. GPay"
          />
        )}
      </form.AppField>
      <ScreenshotField file={shot} onChange={setShot} />
      {asks && (
        <p className="text-xs text-muted-foreground">
          {first} confirms it before it counts in your balance.
        </p>
      )}
      <form.AppForm>
        <form.SubmitButton
          size="lg"
          className="w-full"
          disabled={!ready}
          pending="Recording…"
        >
          Record payment
        </form.SubmitButton>
      </form.AppForm>
    </form>
  );
}

/** Screenshots are images; the server re-encodes them to WebP. */
const SHOT_ACCEPT = "image/jpeg,image/png,image/webp";

/** Optional proof of the payment (a UPI app's screenshot), uploaded with it. */
function ScreenshotField({
  file,
  onChange,
}: {
  file: File | null;
  onChange: (f: File | null) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  useEffect(() => {
    if (!file) return setPreview(null);
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">Payment screenshot (optional)</p>
      <input
        ref={input}
        type="file"
        accept={SHOT_ACCEPT}
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (!f) return;
          if (f.size > MAX_ATTACHMENT_BYTES)
            return void toast.error("Files can be up to 10 MB");
          onChange(f);
        }}
      />
      {file && preview ? (
        <div className="flex items-center gap-3 rounded-xl border bg-card p-2">
          <img
            src={preview}
            alt="Payment screenshot"
            className="size-14 rounded-lg object-cover"
          />
          <p className="min-w-0 flex-1 truncate text-sm">{file.name}</p>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Remove screenshot"
            onClick={() => onChange(null)}
          >
            <X />
          </Button>
        </div>
      ) : (
        <Button
          type="button"
          variant="outline"
          className="w-full border-dashed"
          onClick={() => input.current?.click()}
        >
          <ImagePlus />
          Add screenshot
        </Button>
      )}
    </div>
  );
}
