/**
 * Local files waiting to be attached (add sheet, drafts, outbox) live under
 * Documents/receipts: photos as JPEGs, PDFs shared in as
 * `<uuid>--<their name>.pdf` (`lib/share-in.ts`).
 */

/** A local file waiting to be attached: a PDF (shared in), else a photo. */
export const isLocalPdf = (uri: string) => /\.pdf$/i.test(uri);

/** The name a local PDF is shown and uploaded with
 * (`<uuid>--<its name>.pdf` → `<its name>.pdf`). */
export const localPdfName = (uri: string) => {
  const file = decodeURIComponent(uri.split("/").pop() ?? "");
  const name = file.includes("--") ? file.slice(file.indexOf("--") + 2) : "";
  return name && name !== ".pdf" ? name : "Receipt.pdf";
};
