import {
  Camera,
  Crop as CropIcon,
  ImagePlus,
  RefreshCw,
  Undo2,
  WifiOff,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import type { Crop } from "./crop-editor";

export function Picker({
  dragging,
  onCamera,
  onGallery,
  error,
}: {
  dragging: boolean;
  onCamera: () => void;
  onGallery: () => void;
  error?: string;
}) {
  return (
    <div
      className={cn(
        "flex w-full max-w-md flex-col items-center gap-6 rounded-3xl border border-dashed border-white/15 px-6 py-10 text-center transition-colors",
        dragging && "border-white/60 bg-white/5",
      )}
    >
      <button
        type="button"
        onClick={onCamera}
        aria-label="Take a photo of the receipt"
        className="scan-orb scan-orb-lg grid size-28 place-items-center rounded-full transition-transform active:scale-95"
      >
        <Camera className="size-11" />
      </button>
      <div className="space-y-1">
        <p className="text-lg font-semibold">Point at the bill and snap</p>
        <p className="text-sm text-white/60">
          Flat, well lit, the whole receipt in view. Screenshots of food or
          shopping apps work too.
        </p>
      </div>
      <div className="flex w-full flex-col gap-2 sm:flex-row">
        <Button className="flex-1" size="lg" onClick={onCamera}>
          <Camera /> Take photo
        </Button>
        <Button
          className="flex-1 border-white/20 bg-white/5 text-white hover:bg-white/10 hover:text-white"
          variant="outline"
          size="lg"
          onClick={onGallery}
        >
          <ImagePlus /> From gallery
        </Button>
      </div>
      <p className="hidden text-xs text-white/40 md:block">
        …or drop an image here, or paste one with ⌘V / Ctrl+V
      </p>
      {error && <p className="text-sm text-red-300">{error}</p>}
    </div>
  );
}

/** On the photo after a scan: what was cropped, and the crop tools. */
export function CropBar({
  crop,
  failed,
  onEdit,
  onUndo,
  onRescan,
}: {
  crop: (Crop & { auto: boolean }) | null;
  failed: boolean;
  onEdit: () => void;
  onUndo: () => void;
  onRescan: () => void;
}) {
  const chip =
    "flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-medium transition-colors hover:bg-white/15 [&_svg]:size-3.5";
  return (
    <div className="absolute inset-x-0 bottom-2 flex justify-center px-2">
      <div className="flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded-full bg-black/70 p-1 text-white shadow-lg backdrop-blur">
        {crop && (
          <span className="px-2 text-xs text-white/70">
            {crop.auto ? "Auto-cropped" : "Cropped"}
          </span>
        )}
        {failed && (
          <span className="px-2 text-xs text-red-300">Couldn't crop</span>
        )}
        <button type="button" className={chip} onClick={onEdit}>
          <CropIcon /> {crop ? "Adjust" : "Crop"}
        </button>
        {crop && (
          <>
            <button type="button" className={chip} onClick={onUndo}>
              <Undo2 /> Undo
            </button>
            {!crop.auto && (
              <button
                type="button"
                className={chip}
                onClick={onRescan}
                title="Read the cropped photo again (counts as a scan)"
              >
                <RefreshCw /> Read again
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export function ErrorCard({
  error,
  onRetry,
  onOther,
  onManual,
}: {
  error: { message: string; offline: boolean } | null;
  onRetry: () => void;
  onOther: () => void;
  onManual: () => void;
}) {
  return (
    <div className="flex flex-col items-center gap-3 py-6 text-center">
      {error?.offline && <WifiOff className="size-8 text-muted-foreground" />}
      <p className="font-semibold">
        {error?.offline ? "You're offline" : "Couldn't read that one"}
      </p>
      <p className="text-sm text-muted-foreground">
        {error?.offline
          ? "Scanning needs a connection. You can still add it by hand, photo included."
          : error?.message}
      </p>
      <div className="flex w-full flex-col gap-2 pt-2">
        {!error?.offline && <Button onClick={onRetry}>Try again</Button>}
        <Button variant="outline" onClick={onManual}>
          Add it by hand
        </Button>
        <Button variant="ghost" onClick={onOther}>
          Use another photo
        </Button>
      </div>
    </div>
  );
}
