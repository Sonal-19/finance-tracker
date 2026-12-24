import { FtSounds } from "../../modules/ft-native";
import { usePrefs } from "./prefs";

export function playSaved(type: "credit" | "debit") {
  if (!usePrefs.getState().saveSound) return;
  try {
    FtSounds?.playSound(type === "credit" ? "income" : "expense");
  } catch {
    // Sound is a nicety: never let it break saving.
  }
}
