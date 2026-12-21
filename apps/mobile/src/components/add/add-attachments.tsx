import { useEffect, useRef, useState } from "react";
import { Keyboard } from "react-native";

import { AttachmentStrip } from "@/components/attachment-strip";
import {
  attachFrom,
  type AttachOwner,
  type AttachSource,
  isLocalPdf,
  localPdfName,
  MAX_ATTACHMENTS,
  rotateLocal,
  useAttachments,
  useDeleteAttachment,
  usePendingAttachments,
} from "@/lib/attachments";
import { haptic } from "@/lib/haptics";
import { queueAttachment } from "@/lib/outbox";
import { canCrop, cropLocalPhoto, cropSavedPhoto } from "@/lib/photo-crop";
import { forgetReceiptImage } from "@/lib/receipt";
import { useLatest } from "@/lib/use-latest";

type SetPhotos = (fn: (list: string[]) => string[]) => void;

/**
 * A form's files: saved ones (editing), ones still uploading, and local
 * photos/PDFs picked here (kept until Save queues them). The add sheet's
 * (a transaction), the bill sheet's (`owner="split"`) and the recurring
 * rule's (`owner="recurring"`).
 */
export function AddAttachments(props: {
  editId: number;
  photos: string[];
  setPhotos: SetPhotos;
  owner?: AttachOwner;
}) {
  const { editId, photos, setPhotos } = props;
  const owner = props.owner ?? "transaction";
  const saved = useAttachments(editId, owner);
  const uploading = usePendingAttachments(editId || -1, owner);
  const removeSaved = useDeleteAttachment(editId, owner);
  const fileCount =
    (saved.data?.length ?? 0) + uploading.length + photos.length;

  const addPhoto = async (source: AttachSource) => {
    if (fileCount >= MAX_ATTACHMENTS) return;
    Keyboard.dismiss();
    const uri = await attachFrom(source);
    if (uri) {
      haptic("success");
      setPhotos((list) => [...list, uri]);
    }
  };

  return (
    <AttachmentStrip
      txnId={editId}
      owner={owner}
      saved={saved.data ?? []}
      local={[
        ...uploading.map((o) => ({
          key: o.opId,
          uri: o.uri,
          status: o.status,
        })),
        ...photos.map((uri) => ({ key: uri, uri })),
      ]}
      onAdd={(source) => void addPhoto(source)}
      onRemoveLocal={(key) => {
        if (!photos.includes(key)) return;
        forgetReceiptImage(key);
        setPhotos((list) => list.filter((u) => u !== key));
      }}
      onRotateLocal={async (key) => {
        if (!photos.includes(key) || isLocalPdf(key)) return;
        haptic("tap");
        try {
          const turned = await rotateLocal(key);
          setPhotos((list) => list.map((u) => (u === key ? turned : u)));
        } catch {}
      }}
      onCropLocal={
        !canCrop
          ? undefined
          : async (key) => {
              if (!photos.includes(key) || isLocalPdf(key)) return;
              Keyboard.dismiss();
              const cropped = await cropLocalPhoto(key);
              if (!cropped) return;
              forgetReceiptImage(key);
              setPhotos((list) => list.map((u) => (u === key ? cropped : u)));
            }
      }
      onCropSaved={
        editId && canCrop
          ? (a) => void cropSavedPhoto(editId, a, owner)
          : undefined
      }
      onRemoveSaved={editId ? (a) => removeSaved(a.id) : undefined}
    />
  );
}

/**
 * Files picked in a form that has no draft (bill, recurring rule): kept in
 * state, queued through the outbox by `queue(id)` once the form has saved,
 * and dropped from the device when the form closes without saving.
 */
export function useFormFiles(owner: "split" | "recurring", label: string) {
  const [photos, setPhotos] = useState<string[]>([]);
  const latest = useLatest(photos);
  const queued = useRef<string[]>([]);
  useEffect(
    () => () => {
      for (const u of latest.current)
        if (!queued.current.includes(u)) forgetReceiptImage(u);
    },
    [latest],
  );
  const queue = (id: number) => {
    queued.current = latest.current;
    for (const uri of latest.current)
      queueAttachment(
        id,
        uri,
        isLocalPdf(uri) ? localPdfName(uri) : label,
        owner,
      );
  };
  return { photos, setPhotos: setPhotos as SetPhotos, queue };
}
