import { Share } from "react-native";

import { FtShare } from "../../../modules/ft-native";

/**
 * Opens the system share sheet with the picture (a local file URI) and/or
 * the text. Prefers the native module, which sends both together on
 * Android and iPhone; React Native's Share is the fallback for builds made
 * before it (iPhone: picture alone or text alone; Android: text only).
 * Resolves whether it was shared (Android: once the sheet was shown).
 */
export async function sendShare(picture: string | null, text: string | null) {
  if (FtShare?.shareImage) return FtShare.shareImage(picture, text);
  // The file alone: adding a message makes iOS share it as a plain file.
  const res = picture
    ? await Share.share({ url: picture })
    : await Share.share({ message: text ?? "" });
  return res.action === Share.sharedAction;
}
