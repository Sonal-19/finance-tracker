import { QR_COLORS } from "$/lib/utils/theme-tokens";
import { Copy, Download, QrCode, Share2 } from "lucide-react";
import { QRCodeCanvas } from "qrcode.react";
import { toast } from "sonner";

import { ResponsiveSheet } from "@/components/common/responsive-sheet";
import { Button } from "@/components/ui/button";
import { formatAmount } from "@/lib/format";

import { useLinkQr } from "./use-link-qr";

export function LinkQrButton(props: { onClick: () => void }) {
  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label="Share with QR code"
      title="Share with QR code"
      onClick={props.onClick}
    >
      <QrCode />
    </Button>
  );
}

export function LinkQrSheet(props: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  url: string;
  message: string | null;
  upiId: string | null | undefined;
  payeeName?: string | null;
  due?: number | null;
}) {
  const { upi, due, linkQr, text, title, picture, save, share } =
    useLinkQr(props);

  return (
    <ResponsiveSheet
      open={props.open}
      onOpenChange={props.onOpenChange}
      title="Share with QR code"
      description={
        upi
          ? "Scan to open the page. It has a UPI QR to pay you."
          : "Scan to open the page."
      }
    >
      <div className="flex flex-col items-center gap-4">
        <div className="flex flex-col items-center gap-2 rounded-3xl bg-linear-to-br from-hero to-hero-end p-5 text-white">
          <p className="max-w-60 truncate text-center font-bold">{title}</p>
          {due ? (
            <p className="text-center leading-tight">
              <span className="block text-[11px] font-semibold tracking-wider uppercase opacity-80">
                Amount due
              </span>
              <span className="text-2xl font-extrabold tabular-nums">
                {formatAmount(due)}
              </span>
            </p>
          ) : null}
          <div className="rounded-2xl bg-white p-3">
            <QRCodeCanvas
              ref={linkQr}
              value={props.url || " "}
              size={208}
              marginSize={0}
              bgColor={QR_COLORS.bg}
              fgColor={QR_COLORS.fg}
            />
          </div>
          {upi ? (
            <p className="max-w-60 truncate text-center text-xs opacity-90">
              Pay {upi.payeeName} by UPI · {upi.id}
            </p>
          ) : (
            <p className="text-xs opacity-90">No account needed to open it</p>
          )}
        </div>
        {!upi && (
          <p className="text-center text-xs text-muted-foreground">
            Add a UPI ID in Settings to show who to pay.
          </p>
        )}
        <p className="w-full truncate rounded-xl bg-muted px-3 py-2 text-xs text-muted-foreground">
          {props.url}
        </p>
        <div className="grid w-full grid-cols-3 gap-2">
          <Button onClick={share}>
            <Share2 /> Share
          </Button>
          <Button
            variant="outline"
            onClick={async () => {
              const f = await picture();
              if (f) save(f);
            }}
          >
            <Download /> Save
          </Button>
          <Button
            variant="outline"
            onClick={async () => {
              await navigator.clipboard.writeText(text);
              toast.success("Link copied");
            }}
          >
            <Copy /> Copy link
          </Button>
        </div>
      </div>
    </ResponsiveSheet>
  );
}
