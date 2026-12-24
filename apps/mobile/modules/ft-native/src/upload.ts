import { load } from "./load";

export type FtUploadModule = {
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
