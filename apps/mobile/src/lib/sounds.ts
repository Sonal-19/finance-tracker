import { FtSounds } from "../../modules/ft-native";
import { usePrefs } from "./prefs";

/**
 * The short "saved" chime after adding income or an expense (off unless
 * turned on in Settings → Sounds). Played natively (`FtSounds.playSound`: iOS system
 * sound, Android SoundPool), so it's silent in silent mode and mixes with
 * music. Sounds made by `scripts/make-sounds.ts`.
 */
export function playSaved(type: "credit" | "debit") {
  if (!usePrefs.getState().saveSound) return;
  try {
    FtSounds?.playSound(type === "credit" ? "income" : "expense");
  } catch {
    // Sound is a nicety: never let it break saving.
  }
}
