import { Keyboard } from "react-native";
import { AttachmentStrip } from "@/components/attachment-strip";
import {
  type AttachSource,
  attachFrom,
  isLocalPdf,
  MAX_ATTACHMENTS,
  rotateLocal,
  useAttachments,
  useDeleteAttachment,
  usePendingAttachments,
} from "@/lib/attachments";
import { haptic } from "@/lib/haptics";
import { canCrop, cropLocalPhoto, cropSavedPhoto } from "@/lib/photo-crop";
import { forgetReceiptImage } from "@/lib/receipt";

type SetPhotos = (fn: (list: string[]) => string[]) => void;

/**
 * The add sheet's files: saved ones (editing), ones still uploading, and
 * local photos/PDFs picked here (kept in the draft until Save queues them).
 */
export function AddAttachments(props: {
  editId: number;
  photos: string[];
  setPhotos: SetPhotos;
}) {
  const { editId, photos, setPhotos } = props;
  const saved = useAttachments(editId);
  const uploading = usePendingAttachments(editId || -1);
  const removeSaved = useDeleteAttachment(editId);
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
        editId && canCrop ? (a) => void cropSavedPhoto(editId, a) : undefined
      }
      onRemoveSaved={editId ? (a) => removeSaved(a.id) : undefined}
    />
  );
}
