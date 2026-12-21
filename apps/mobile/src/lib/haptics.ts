import * as Haptics from "expo-haptics";

import { usePrefs } from "./prefs";

/**
 * One place for every buzz, so Settings → Haptics can turn them all off.
 * Same vocabulary as the web's `haptic()`.
 */
type Kind =
  | "tap"
  | "select"
  | "light"
  | "medium"
  | "heavy"
  | "success"
  | "warning"
  | "error";

export function haptic(kind: Kind = "tap") {
  if (!usePrefs.getState().haptics) return;
  const run = () => {
    switch (kind) {
      case "select":
        return Haptics.selectionAsync();
      case "light":
      case "tap":
        return Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      case "medium":
        return Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      case "heavy":
        return Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
      case "success":
        return Haptics.notificationAsync(
          Haptics.NotificationFeedbackType.Success,
        );
      case "warning":
        return Haptics.notificationAsync(
          Haptics.NotificationFeedbackType.Warning,
        );
      case "error":
        return Haptics.notificationAsync(
          Haptics.NotificationFeedbackType.Error,
        );
    }
  };
  void run().catch(() => {});
}
