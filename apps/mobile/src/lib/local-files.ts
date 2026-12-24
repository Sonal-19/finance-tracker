export const isLocalPdf = (uri: string) => /\.pdf$/i.test(uri);

export const localPdfName = (uri: string) => {
  const file = decodeURIComponent(uri.split("/").pop() ?? "");
  const name = file.includes("--") ? file.slice(file.indexOf("--") + 2) : "";
  return name && name !== ".pdf" ? name : "Receipt.pdf";
};
