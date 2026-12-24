import { AppError } from "$/lib/errors";

export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;

const TYPES = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
} as const;

type AttachmentType = keyof typeof TYPES;

const startsWith = (b: Uint8Array, sig: number[], at = 0) =>
  sig.every((v, i) => b[at + i] === v);

export function sniffType(b: Uint8Array): AttachmentType | null {
  if (startsWith(b, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (startsWith(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
    return "image/png";
  if (
    startsWith(b, [0x52, 0x49, 0x46, 0x46]) &&
    startsWith(b, [0x57, 0x45, 0x42, 0x50], 8)
  )
    return "image/webp";
  if (startsWith(b, [0x25, 0x50, 0x44, 0x46, 0x2d])) return "application/pdf";
  return null;
}

const WEBP_QUALITY = 80;

const MAX_IMAGE_SIDE = 2560;

const MAX_IMAGE_PIXELS = 64_000_000;

export const isImageType = (type: AttachmentType) => type.startsWith("image/");

function compressImage(data: Uint8Array) {
  return new Bun.Image(data, { maxPixels: MAX_IMAGE_PIXELS })
    .resize(MAX_IMAGE_SIDE, MAX_IMAGE_SIDE, {
      fit: "inside",
      withoutEnlargement: true,
    })
    .webp({ quality: WEBP_QUALITY })
    .bytes();
}

export function cleanFileName(name: string, type: AttachmentType) {
  const base =
    name
      .replace(/\.[a-z0-9]{1,5}$/i, "")
      // eslint-disable-next-line no-control-regex -- stripping them is the point
      .replace(/[\x00-\x1f\x7f/\\]/g, "")
      .trim()
      .slice(0, 80) || "attachment";
  return `${base}.${TYPES[type]}`;
}

export const newAttachmentKey = (
  userId: number,
  folder: number | string,
  type: AttachmentType,
) => `attachments/${userId}/${folder}/${crypto.randomUUID()}.${TYPES[type]}`;

export async function readUpload(file: File) {
  if (file.size > MAX_ATTACHMENT_BYTES)
    throw new AppError(413, "Files can be up to 10 MB");
  const data = new Uint8Array(await file.arrayBuffer());
  const type = sniffType(data);
  if (!type)
    throw new AppError(
      415,
      "Only JPG, PNG, WebP images and PDFs can be attached",
    );
  if (!isImageType(type)) return { data, type };
  try {
    return { data: await compressImage(data), type: "image/webp" as const };
  } catch (e) {
    if ((e as { code?: string }).code === "ERR_IMAGE_TOO_MANY_PIXELS")
      throw new AppError(413, "That image is too large to process");
    throw new AppError(415, "That image couldn't be read. Try another photo.");
  }
}
