// The receipt scanner overlay. Loaded on demand (React.lazy in the app
// shell), so none of this — or the canvas effects — is in the main bundle.

import { Sparkles, X } from "lucide-react";
import { lazy, Suspense } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { ReviewCard } from "./review-card";
import { prefersReducedMotion } from "./scan-fx";
import { pickImage } from "./scan-image";
import { CropBar, ErrorCard, Picker } from "./scan-parts";
import { HINTS, useScanner } from "./use-scanner";

// The editor loads only when it's opened, never with the scanner itself.
const CropEditor = lazy(() => import("./crop-editor"));

export default function ReceiptScanner() {
  const {
    open,
    close,
    step,
    file,
    ratio,
    photo,
    scan,
    error,
    hint,
    dragging,
    setDragging,
    form,
    setForm,
    original,
    crop,
    cropping,
    setCropping,
    cropError,
    cropAnimating,
    turning,
    turned,
    cameraInput,
    galleryInput,
    canvasRef,
    imgRef,
    frameRef,
    fxRef,
    refs,
    setImgReady,
    reset,
    start,
    rescan,
    applyCrop,
    undoCrop,
    amount,
    valid,
    shown,
    saving,
    saveNow,
    moreOptions,
  } = useScanner();

  if (!open) return null;

  const reading = step === "reading";
  const review = step === "reveal" || step === "review";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Scan receipt"
      className="fixed inset-0 z-[60] flex flex-col bg-neutral-950/95 text-white backdrop-blur-xl"
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        const f = pickImage(e.dataTransfer.files);
        if (f) void start(f);
      }}
      onPointerDown={() => step === "reveal" && fxRef.current?.skip()}
    >
      <header className="pt-safe flex items-center gap-2 px-4 py-3">
        <span className="scan-orb grid size-8 place-items-center rounded-full">
          <Sparkles className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold leading-tight">Scan receipt</p>
          <p className="truncate text-xs text-white/60" aria-live="polite">
            {step === "pick"
              ? "Take a photo or pick one. You can check everything before saving."
              : turning
                ? "Turning it the right way up…"
                : reading
                  ? HINTS[hint]
                  : step === "reveal"
                    ? "Tap to skip"
                    : step === "review" && scan
                      ? `Read ${scan.words.length} words in ${(scan.ms / 1000).toFixed(1)}s${turned ? " · turned upright" : ""}`
                      : ""}
          </p>
        </div>
        <Button
          variant="ghost"
          size="icon"
          className="text-white hover:bg-white/10 hover:text-white"
          onClick={close}
          aria-label="Close scanner"
        >
          <X />
        </Button>
      </header>

      <input
        ref={cameraInput}
        type="file"
        accept="image/*"
        capture="environment"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) void start(f);
        }}
      />
      <input
        ref={galleryInput}
        type="file"
        // Leaving HEIC out makes iPhones hand over a JPEG.
        accept="image/jpeg,image/png,image/webp"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) void start(f);
        }}
      />

      <div className="flex min-h-0 flex-1 flex-col gap-4 px-4 pb-4 md:flex-row md:px-6 md:pb-6">
        {/* The photo (or the picker) */}
        <div
          className={cn(
            "relative grid min-h-0 place-items-center",
            review ? "h-[34vh] shrink-0 md:h-auto md:flex-1" : "flex-1",
          )}
          // The photo's frame is sized from this box (container units).
          style={{ containerType: "size" }}
        >
          {step === "pick" || (step === "error" && !photo) ? (
            <Picker
              dragging={dragging}
              onCamera={() => cameraInput.current?.click()}
              onGallery={() => galleryInput.current?.click()}
              error={step === "error" ? error?.message : undefined}
            />
          ) : (
            photo && (
              <div
                ref={frameRef}
                className={cn(
                  "relative rounded-2xl p-[3px] transition-[filter,opacity] duration-700",
                  reading && "scan-ring",
                  step === "review" && "opacity-80",
                )}
                style={{
                  width: `min(100cqw, calc(100cqh * ${ratio}))`,
                  aspectRatio: String(ratio),
                }}
              >
                <img
                  ref={imgRef}
                  src={photo}
                  alt="Your receipt"
                  onLoad={() => setImgReady(true)}
                  className="block size-full rounded-[13px] object-contain"
                />
                {step === "review" && original && !cropAnimating && (
                  <CropBar
                    crop={crop}
                    failed={cropError}
                    onEdit={() => setCropping(true)}
                    onUndo={() => void undoCrop()}
                    onRescan={() => void rescan()}
                  />
                )}
              </div>
            )
          )}
        </div>

        {/* The card: what was read, editable */}
        {(review || (step === "error" && photo)) && (
          <section
            className={cn(
              "scan-card min-h-0 flex-1 overflow-y-auto rounded-3xl bg-card p-4 text-card-foreground shadow-2xl md:w-[26rem] md:flex-none md:p-5",
            )}
          >
            {step === "error" ? (
              <ErrorCard
                error={error}
                onRetry={() => file && void start(file)}
                onOther={reset}
                onManual={moreOptions}
              />
            ) : (
              form && (
                <ReviewCard
                  form={form}
                  setForm={setForm}
                  scan={scan}
                  refs={refs}
                  shown={shown}
                  valid={valid}
                  amount={amount}
                  saving={saving}
                  onSave={saveNow}
                  onMore={moreOptions}
                  onReset={reset}
                />
              )
            )}
          </section>
        )}
      </div>

      <canvas
        ref={canvasRef}
        aria-hidden
        className="pointer-events-none fixed inset-0 z-[65] size-full"
      />
      {cropping && original && (
        <Suspense
          fallback={<div className="fixed inset-0 z-[70] bg-neutral-950" />}
        >
          <CropEditor
            original={original.file}
            words={original.words}
            initial={crop}
            onCancel={() => setCropping(false)}
            onApply={(next, view) => void applyCrop(next, "manual", view)}
          />
        </Suspense>
      )}
      {prefersReducedMotion() && reading && (
        <p className="sr-only" aria-live="polite">
          Reading your receipt
        </p>
      )}
    </div>
  );
}
