import { Share } from "react-native";

import { FtShare } from "../../../modules/ft-native";

export async function sendShare(picture: string | null, text: string | null) {
  if (FtShare?.shareImage) return FtShare.shareImage(picture, text);
  const res = picture
    ? await Share.share({ url: picture })
    : await Share.share({ message: text ?? "" });
  return res.action === Share.sharedAction;
}
