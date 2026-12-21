import { isHex, mix, onColor, QR_COLORS } from "$/lib/utils/theme";
import { Copy, Download, QrCode, Share2 } from "lucide-react";
import { QRCodeCanvas } from "qrcode.react";
import { useRef } from "react";
import { toast } from "sonner";

import { ResponsiveSheet } from "@/components/common/responsive-sheet";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/use-auth";
import { formatAmount } from "@/lib/format";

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

/** A theme colour from the page's CSS variables, else `fallback`. */
function cssVar(name: string, fallback: string) {
  const v = getComputedStyle(document.documentElement)
    .getPropertyValue(name)
    .trim();
  return isHex(v) ? v : fallback;
}

function loadImage(src: string) {
  return new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function roundRect(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string,
) {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  g.fillStyle = fill;
  g.fill();
}

/**
 * A share link as one QR code: the link itself (scan to open the page,
 * which has its own UPI QR to pay). With a UPI ID, the payee and ID are
 * shown as text only, so a camera never picks the wrong code. Shares or
 * saves it as a picture with the link. Never a `upi://` link.
 */
export function LinkQrSheet(props: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  url: string;
  message: string | null;
  upiId: string | null | undefined;
  payeeName?: string | null;
  /** What they still owe you (paise); shown big on the picture. Null or
   * ≤ 0 leaves it off (settled, or you owe them). */
  due?: number | null;
}) {
  const upi = useLinkUpi(props.upiId, props.payeeName);
  const due = props.due && props.due > 0 ? props.due : null;
  const linkQr = useRef<HTMLCanvasElement>(null);
  const text = props.message ? `${props.message}\n${props.url}` : props.url;
  const title = props.message || "Our shared bills";

  /** A 1080×1350 PNG in the theme's hero colours, like the phone's card. */
  const picture = async () => {
    const qr = linkQr.current;
    if (!qr) return null;
    const c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    const g = c.getContext("2d");
    if (!g) return null;
    const font = getComputedStyle(document.body).fontFamily;
    const hero = cssVar("--hero", "#0f766e");
    const heroEnd = cssVar("--hero-end", mix(hero, "#000000", 0.3));
    const card = cssVar("--card", "#ffffff");
    const primary = cssVar("--primary", hero);
    const muted = cssVar("--muted-foreground", "#6b7280");
    const ink = onColor(hero);
    const pad = 66;

    const bg = g.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, hero);
    bg.addColorStop(1, heroEnd);
    g.fillStyle = bg;
    g.fillRect(0, 0, W, H);

    const [owl, icon] = await Promise.all([
      loadImage("/owl.svg"),
      loadImage("/pwa-192.png"),
    ]);
    if (owl) {
      g.globalAlpha = 0.14;
      g.drawImage(owl, W - 510, -150, 720, 770);
      g.globalAlpha = 1;
    }

    // Header: icon + name.
    g.textBaseline = "middle";
    if (icon) {
      g.save();
      g.beginPath();
      g.roundRect(pad, pad, 90, 90, 24);
      g.clip();
      g.drawImage(icon, pad, pad, 90, 90);
      g.restore();
    }
    g.fillStyle = ink;
    g.textAlign = "left";
    g.font = `800 54px ${font}`;
    g.fillText("SpentOwl", pad + 117, pad + 47);

    // Title and line under it.
    g.textBaseline = "alphabetic";
    g.font = `800 78px ${font}`;
    g.fillText(title, pad, due ? 290 : 310, W - pad * 2);
    g.globalAlpha = 0.85;
    g.font = `600 39px ${font}`;
    g.fillText(
      "Scan to see the bills and settle up",
      pad,
      due ? 348 : 370,
      W - pad * 2,
    );
    g.globalAlpha = 1;

    // What's owed, big, above the QR (which shrinks to make room).
    if (due) {
      g.globalAlpha = 0.8;
      g.font = `800 30px ${font}`;
      g.fillText("AMOUNT DUE", pad, 428);
      g.globalAlpha = 1;
      g.font = `800 104px ${font}`;
      g.fillText(formatAmount(due), pad, 522, W - pad * 2);
    }

    // The one QR on a card.
    const side = due ? 440 : 564;
    const tile = side + 48;
    const panelW = tile + 84;
    const panelX = (W - panelW) / 2;
    const panelY = due ? 572 : 430;
    roundRect(g, panelX, panelY, panelW, tile + 126, 78, card);
    const tileX = (W - tile) / 2;
    roundRect(g, tileX, panelY + 42, tile, tile, 48, QR_COLORS.bg);
    g.imageSmoothingEnabled = false;
    g.drawImage(qr, tileX + 24, panelY + 66, side, side);
    g.fillStyle = muted;
    g.textAlign = "center";
    g.font = `700 33px ${font}`;
    g.fillText("Point your phone camera here", W / 2, panelY + tile + 96);

    // Footer: who to pay (text only) and the site.
    const footY = H - pad - 30;
    g.font = `800 39px ${font}`;
    const site = "spentowl.com";
    const pillW = g.measureText(site).width + 72;
    roundRect(g, W - pad - pillW, footY - 42, pillW, 84, 42, card);
    g.fillStyle = primary;
    g.fillText(site, W - pad - pillW / 2, footY + 14);
    g.fillStyle = ink;
    g.textAlign = "left";
    const room = W - pad * 2 - pillW - 36;
    if (upi) {
      g.globalAlpha = 0.8;
      g.font = `800 30px ${font}`;
      g.fillText(
        `PAY ${upi.payeeName.toUpperCase()} BY UPI`,
        pad,
        footY - 12,
        room,
      );
      g.globalAlpha = 1;
      g.font = `700 45px ${font}`;
      g.fillText(upi.id, pad, footY + 40, room);
    } else {
      g.globalAlpha = 0.9;
      g.font = `600 39px ${font}`;
      g.fillText("No account needed to open it.", pad, footY + 14, room);
      g.globalAlpha = 1;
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
          {/* QR codes need dark-on-light to scan, whatever the theme. */}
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
