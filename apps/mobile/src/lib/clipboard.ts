import { FtClipboard } from "../../modules/ft-native";

/** Put plain text on the system clipboard (`FtClipboard`, our own module). */
export function copyText(text: string) {
  FtClipboard?.setString(text);
}
