import { FtClipboard } from "../../modules/ft-native";

export function copyText(text: string) {
  FtClipboard?.setString(text);
}
