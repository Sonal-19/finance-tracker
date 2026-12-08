import { load } from "./load";

/** ios/Upload, android/…/upload. */
export type FtUploadModule = {
  /** multipart POST of a file on disk; rejects when there's no answer. */
  uploadFile(
    url: string,
    headers: Record<string, string>,
    fields: Record<string, string>,
    fileUri: string,
    fileName: string,
    mimeType: string,
  ): Promise<{ status: number; body: string }>;
};

export const FtUpload = load<FtUploadModule>("FtUpload");
