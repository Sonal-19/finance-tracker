import { Copy } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { useState } from "react";
import { toast } from "sonner";
import { Field } from "@/components/common/field";
import { Input } from "@/components/ui/input";
import { upiLink } from "@/hooks/use-shares";
import { fromAmount, toAmount } from "@/lib/format";
import { CURRENCY_SYMBOL } from "$/lib/utils/currency";

// Not a form: the amount only fills the QR, nothing is sent.
/** A UPI QR and copyable UPI ID for paying the link's owner. No `upi://`
 * intent button: NPCI blocks payments started from links. */
export function PayCard({
  upi,
  due,
  note,
}: {
  upi: { id: string; payeeName: string; button: "hidden" | "shown" };
  /** What is still owed, when the book tracks that. */
  due: number | null;
  note: string;
}) {
  const [text, setText] = useState(due ? String(fromAmount(due)) : "");
  const amount = toAmount(Number(text) || 0);
  const link = upiLink({ ...upi, amount, note });

  return (
    <section className="rounded-3xl border bg-card p-5 print:hidden">
      <h2 className="font-semibold">Pay {upi.payeeName}</h2>
      <p className="text-sm text-muted-foreground">
        Scan this QR code with any UPI app, or copy the UPI ID.
      </p>
      <div className="mt-4 flex flex-col items-center gap-4 sm:flex-row sm:items-start">
        {/* QR codes need dark-on-light to scan, whatever the theme. */}
        <div className="rounded-2xl bg-white p-3">
          <QRCodeSVG value={link} size={176} marginSize={0} />
        </div>
        <div className="w-full min-w-0 flex-1 space-y-3">
          <Field
            label={`Amount (${CURRENCY_SYMBOL})`}
            htmlFor="pay-amount"
            hint="Leave empty to type it in your UPI app."
          >
            <Input
              id="pay-amount"
              inputMode="decimal"
              placeholder="0"
              value={text}
              onChange={(e) => {
                const v = e.target.value.replace(/[^\d.]/g, "");
                if (/^\d{0,8}(\.\d{0,2})?$/.test(v)) setText(v);
              }}
            />
          </Field>
          <button
            type="button"
            className="flex w-full items-center justify-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(upi.id);
                toast.success("UPI ID copied");
              } catch {
                toast.error("Couldn't copy");
              }
            }}
          >
            <span className="tabular truncate">{upi.id}</span>
            <Copy className="size-3.5 shrink-0" />
          </button>
        </div>
      </div>
    </section>
  );
}
