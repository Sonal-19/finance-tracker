import { todayStr } from "@/lib/format";

// Photo helpers for the receipt scanner.

export const MAX_SIDE = 2000;

/** Upright, at most 2000px, as JPEG: what is sent, shown and attached (so
 * the boxes Google returns line up with what is on screen). */
export async function prepareImage(file: File) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const k = Math.min(
      1,
      MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight),
    );
    const w = Math.round(img.naturalWidth * k);
    const h = Math.round(img.naturalHeight * k);
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    const blob = await new Promise<Blob | null>((r) =>
      canvas.toBlob(r, "image/jpeg", 0.88),
    );
    if (!blob) throw new Error("encode");
    const stamp = todayStr().replaceAll("-", "");
    return {
      file: new File([blob], `receipt-${stamp}.jpg`, { type: "image/jpeg" }),
      ratio: w / h,
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** How see-through the photo is drawn (the frame fades it while reviewing),
 * so the animation layers match it exactly. */
export function photoOpacity(img: HTMLImageElement) {
  let o = 1;
  for (let n: HTMLElement | null = img; n; n = n.parentElement)
    o *= Number(getComputedStyle(n).opacity) || 1;
  return o;
}

/** The first image among pasted/dropped things. */
export function pickImage(
  list: FileList | DataTransferItemList | null | undefined,
) {
  if (!list) return null;
  for (let k = 0; k < list.length; k++) {
    const item = list[k]!;
    const f =
      item instanceof File
        ? item
        : item.kind === "file"
          ? item.getAsFile()
          : null;
    if (f?.type.startsWith("image/")) return f;
  }
  return null;
}
