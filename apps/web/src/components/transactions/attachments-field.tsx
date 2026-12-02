import { Crop, FileText, Paperclip, X } from "lucide-react";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import { Spinner } from "@/components/common/states";
import { Label } from "@/components/ui/label";
import {
  ATTACHMENT_ACCEPT,
  attachmentFile,
  attachmentUrl,
  MAX_ATTACHMENTS,
  useAttachments,
  useDeleteAttachment,
  useReplaceAttachment,
  useUploadAttachments,
} from "@/hooks/use-attachments";

// The receipt scanner's crop editor, loaded the first time someone crops.
const CropEditor = lazy(() => import("@/components/scan/crop-editor"));

/** Which image is being cropped, and its photo once loaded. */
type Cropping =
  | { kind: "saved"; id: number; file: File }
  | { kind: "pending"; index: number; file: File };

const cropFileOf = async (
  ...args: Parameters<typeof import("@/components/scan/crop").cropFile>
) => (await import("@/components/scan/crop")).cropFile(...args);

const tile =
  "relative grid size-20 shrink-0 place-items-center overflow-hidden rounded-xl border bg-muted/40";

function Tile({
  href,
  name,
  isPdf,
  src,
  busy,
  onRemove,
  onCrop,
}: {
  href?: string;
  name: string;
  isPdf: boolean;
  src?: string;
  busy?: boolean;
  onRemove: () => void;
  /** images only */
  onCrop?: () => void;
}) {
  const body = isPdf ? (
    <span className="flex flex-col items-center gap-1 px-1 text-muted-foreground">
      <FileText className="size-6" />
      <span className="w-full truncate text-center text-[10px]">{name}</span>
    </span>
  ) : (
    <img src={src} alt={name} className="size-full object-cover" />
  );
  return (
    <div className={tile}>
      {href ? (
        <a
          href={href}
          target="_blank"
          rel="noreferrer"
          title={name}
          className="grid size-full place-items-center"
        >
          {body}
        </a>
      ) : (
        body
      )}
      <button
        type="button"
        aria-label={`Remove ${name}`}
        onClick={onRemove}
        className="absolute top-1 right-1 grid size-6 place-items-center rounded-full bg-black/60 text-white"
      >
        <X className="size-3.5" />
      </button>
      {onCrop && !isPdf && (
        <button
          type="button"
          aria-label={`Crop ${name}`}
          onClick={onCrop}
          disabled={busy}
          className="absolute bottom-1 left-1 grid size-6 place-items-center rounded-full bg-black/60 text-white"
        >
          <Crop className="size-3.5" />
        </button>
      )}
      {busy && (
        <div className="absolute inset-0 grid place-items-center bg-background/60">
          <Spinner />
        </div>
      )}
    </div>
  );
}

/**
 * Bills and receipts for a transaction. With a `transactionId` files upload
 * and delete straight away; without one (a new entry) they wait in `pending`
 * and the form uploads them once the transaction exists.
 */
export function AttachmentsField({
  transactionId,
  pending,
  onPendingChange,
}: {
  transactionId?: number;
  pending: File[];
  onPendingChange: (files: File[]) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const { data: saved = [] } = useAttachments(transactionId);
  const upload = useUploadAttachments(transactionId);
  const del = useDeleteAttachment(transactionId);
  const replace = useReplaceAttachment(transactionId);
  const [cropping, setCropping] = useState<Cropping | null>(null);
  /** the saved image being opened or saved after a crop */
  const [working, setWorking] = useState<number | null>(null);

  const cropSaved = async (a: { id: number; fileName: string }) => {
    setWorking(a.id);
    try {
      const file = await attachmentFile(a);
      setCropping({ kind: "saved", id: a.id, file });
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setWorking(null);
    }
  };

  const applyCrop = async (
    quad: Parameters<typeof cropFileOf>[1],
    turns: number,
  ) => {
    const target = cropping;
    if (!target) return;
    setCropping(null);
    try {
      if (target.kind === "pending") {
        const { file } = await cropFileOf(target.file, quad, turns);
        onPendingChange(pending.map((f, i) => (i === target.index ? file : f)));
        return;
      }
      setWorking(target.id);
      const { file } = await cropFileOf(target.file, quad, turns);
      await replace.mutateAsync({ id: target.id, file });
    } catch (e) {
      if (target.kind === "pending")
        toast.error((e as Error).message || "Couldn't crop that image");
    } finally {
      setWorking(null);
    }
  };

  // Made and revoked in the same effect: with useMemo, StrictMode's extra
  // cleanup revoked the URLs the memo still handed out (broken previews).
  const [previews, setPreviews] = useState<(string | undefined)[]>([]);
  useEffect(() => {
    const urls = pending.map((f) =>
      f.type.startsWith("image/") ? URL.createObjectURL(f) : undefined,
    );
    setPreviews(urls);
    return () => {
      for (const u of urls) if (u) URL.revokeObjectURL(u);
    };
  }, [pending]);

  const count = saved.length + pending.length;
  const room = MAX_ATTACHMENTS - count;

  const onPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = [...(e.target.files ?? [])];
    e.target.value = "";
    if (!picked.length) return;
    if (picked.length > room)
      toast.error(`Up to ${MAX_ATTACHMENTS} files per transaction`);
    const files = picked.slice(0, room);
    if (!files.length) return;
    if (transactionId) upload.mutate(files);
    else onPendingChange([...pending, ...files]);
  };

  return (
    <div className="space-y-2">
      <Label>Bills &amp; receipts (optional)</Label>
      <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-0.5">
        {saved.map((a) => (
          <Tile
            key={a.id}
            href={attachmentUrl(a.id, a.v)}
            src={attachmentUrl(a.id, a.v)}
            name={a.fileName}
            isPdf={a.contentType === "application/pdf"}
            busy={working === a.id}
            onRemove={() => del.mutate(a.id)}
            onCrop={() => void cropSaved(a)}
          />
        ))}
        {pending.map((f, i) => (
          <Tile
            key={`${f.name}-${f.lastModified}-${i}`}
            src={previews[i]}
            name={f.name}
            isPdf={!f.type.startsWith("image/")}
            onRemove={() => onPendingChange(pending.filter((_, j) => j !== i))}
            onCrop={() => setCropping({ kind: "pending", index: i, file: f })}
          />
        ))}
        {upload.isPending && (
          <div className={tile}>
            <Spinner />
          </div>
        )}
        {room > 0 && !upload.isPending && (
          <button
            type="button"
            onClick={() => input.current?.click()}
            className={`${tile} border-dashed text-muted-foreground transition-colors hover:bg-muted`}
          >
            <span className="flex flex-col items-center gap-1 text-[11px]">
              <Paperclip className="size-5" />
              Add file
            </span>
          </button>
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        Photos or PDFs, up to {MAX_ATTACHMENTS} files of 10 MB each.
      </p>
      <input
        ref={input}
        type="file"
        hidden
        multiple
        accept={ATTACHMENT_ACCEPT}
        onChange={onPick}
      />
      {cropping &&
        // On <body>: the sheet's transformed content would pin a `fixed`
        // overlay to itself. React still counts it as inside the sheet, so
        // taps on it don't dismiss the sheet.
        createPortal(
          <Suspense
            fallback={<div className="fixed inset-0 z-[70] bg-neutral-950" />}
          >
            <CropEditor
              original={cropping.file}
              words={[]}
              initial={null}
              onCancel={() => setCropping(null)}
              onApply={(c) => void applyCrop(c.quad, c.turns)}
            />
          </Suspense>,
          document.body,
        )}
    </div>
  );
}
