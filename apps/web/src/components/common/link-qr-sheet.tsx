import { Copy, Download, QrCode, Share2 } from "lucide-react";
import { QRCodeCanvas } from "qrcode.react";
import { useRef } from "react";
import { toast } from "sonner";
import { ResponsiveSheet } from "@/components/common/responsive-sheet";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/use-auth";
import { QR_COLORS } from "$/lib/utils/theme";
import { upiLink } from "$/lib/utils/upi";

/** Who a link's pay QR pays: the link's own UPI ID (and name on it),
 * else the profile's. */
function useLinkUpi(linkUpi?: string | null, linkPayee?: string | null) {
  const { user } = useAuth();
  const own = linkUpi?.trim();
  const id = own || user?.upiId?.trim() || null;
  const name = (own && linkPayee?.trim()) || user?.name?.trim() || id;
  return id && name ? { id, payeeName: name } : null;
}

/** Opens `LinkQrSheet` for one link. */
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

const W = 1080;
const H = 1350;

/**
 * A share link as QR codes: one of the link itself (scan to open the
 * page) and, with a UPI ID, one to pay the sharer. Shares or saves them as
 * a picture with the link. The pay QR is only a QR: never a `upi://` link.
 */
export function LinkQrSheet(props: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  url: string;
  message: string | null;
  upiId: string | null | undefined;
  payeeName?: string | null;
}) {
  const upi = useLinkUpi(props.upiId, props.payeeName);
  const linkQr = useRef<HTMLCanvasElement>(null);
  const payQr = useRef<HTMLCanvasElement>(null);
  const text = props.message ? `${props.message}\n${props.url}` : props.url;

  /** A 1080×1350 PNG: the link's QR, the title, and the pay QR if any. */
  const picture = async () => {
    const open = linkQr.current;
    if (!open) return null;
    const c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    const g = c.getContext("2d");
    if (!g) return null;
    const font = getComputedStyle(document.body).fontFamily;
    g.fillStyle = QR_COLORS.bg;
    g.fillRect(0, 0, W, H);
    g.fillStyle = QR_COLORS.fg;
    g.textAlign = "center";
    g.imageSmoothingEnabled = false;
    const side = upi ? 620 : 760;
    g.font = `700 40px ${font}`;
    g.fillText("SCAN TO OPEN", W / 2, 110);
    g.drawImage(open, (W - side) / 2, 150, side, side);
    g.font = `800 54px ${font}`;
    g.fillText(props.message || "Our shared bills", W / 2, side + 230, W - 120);
    const pay = payQr.current;
    if (upi && pay) {
      g.drawImage(pay, 90, 960, 300, 300);
      g.textAlign = "left";
      g.font = `700 36px ${font}`;
      g.fillText("SCAN TO PAY", 430, 1040);
      g.font = `800 50px ${font}`;
      g.fillText(upi.payeeName, 430, 1110, W - 520);
      g.font = `500 38px ${font}`;
      g.fillText(upi.id, 430, 1165, W - 520);
      g.font = `600 32px ${font}`;
      g.fillText("Any UPI app · spentowl.com", 430, 1240, W - 520);
    } else {
      g.font = `600 34px ${font}`;
      g.fillText("No account needed · spentowl.com", W / 2, 1270);
    }
    const blob = await new Promise<Blob | null>((r) =>
      c.toBlob(r, "image/png"),
    );
    return blob
      ? new File([blob], "spentowl-link.png", { type: "image/png" })
      : null;
  };

  const save = (file: File) => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(file);
    a.download = file.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  const share = async () => {
    const file = await picture();
    if (file && navigator.canShare?.({ files: [file], text })) {
      try {
        await navigator.share({ files: [file], text });
        props.onOpenChange(false);
      } catch {
        /* cancelled */
      }
      return;
    }
    // No file sharing here (most desktops): save the picture, copy the text.
    if (file) save(file);
    await navigator.clipboard.writeText(text).catch(() => {});
    toast.success("Picture saved and link copied");
  };

  return (
    <ResponsiveSheet
      open={props.open}
      onOpenChange={props.onOpenChange}
      title="Share with QR code"
      description={
        upi
          ? "Scan the first to open the page, the second to pay you."
          : "Scan to open the page. Add a UPI ID in Settings to include a QR to pay you."
      }
    >
      <div className="flex flex-col items-center gap-4">
        <div className="flex flex-wrap items-start justify-center gap-4">
          <Tile label="Scan to open">
            <QRCodeCanvas
              ref={linkQr}
              value={props.url || " "}
              size={upi ? 168 : 208}
              marginSize={0}
              bgColor={QR_COLORS.bg}
              fgColor={QR_COLORS.fg}
            />
          </Tile>
          {upi && (
            <Tile label="Scan to pay">
              <QRCodeCanvas
                ref={payQr}
                value={upiLink(upi)}
                size={168}
                marginSize={0}
                bgColor={QR_COLORS.bg}
                fgColor={QR_COLORS.fg}
              />
            </Tile>
          )}
        </div>
        {upi && (
          <p className="text-center text-sm">
            <span className="font-semibold">{upi.payeeName}</span>{" "}
            <span className="text-muted-foreground">· {upi.id}</span>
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

function Tile(props: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-1.5">
      <span className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
        {props.label}
      </span>
      {/* QR codes need dark-on-light to scan, whatever the theme. */}
      <div className="rounded-2xl bg-white p-3">{props.children}</div>
    </div>
  );
}
