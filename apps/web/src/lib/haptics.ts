/**
 * Small taps of feedback for touch actions. Android uses the Vibration API.
 * iOS Safari has none, so we toggle a hidden `<input type="checkbox"
 * switch>` (iOS 18+), which plays the system's switch tick; Safari only
 * does that inside a user gesture, so from a timer it may stay silent.
 * Elsewhere (desktop) this does nothing. Turned off in Settings → Touch &
 * gestures (`USER_CONFIG.GESTURES.HAPTICS`), synced by `setHapticsEnabled`.
 */
export type HapticKind =
  | "selection"
  | "light"
  | "medium"
  | "success"
  | "warning"
  | "error";

const PATTERNS: Record<HapticKind, number | number[]> = {
  selection: 6,
  light: 10,
  medium: 18,
  success: [10, 60, 14],
  warning: [18, 80, 18],
  error: [24, 60, 24, 60, 24],
};

let enabled = true;

export function setHapticsEnabled(on: boolean) {
  enabled = on;
}

const isIOS =
  typeof navigator !== "undefined" &&
  (/iP(hone|ad|od)/.test(navigator.userAgent) ||
    (navigator.userAgent.includes("Macintosh") &&
      navigator.maxTouchPoints > 1));

let iosLabel: HTMLLabelElement | null = null;

/** One hidden switch, made on first use and reused. */
function iosTick() {
  if (!iosLabel) {
    const input = document.createElement("input");
    input.type = "checkbox";
    input.setAttribute("switch", "");
    input.id = "ft-haptic-switch";
    input.tabIndex = -1;
    input.setAttribute("aria-hidden", "true");
    const label = document.createElement("label");
    label.htmlFor = input.id;
    label.setAttribute("aria-hidden", "true");
    label.style.cssText =
      "position:fixed;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none;clip-path:inset(50%)";
    label.append(input);
    document.body.append(label);
    iosLabel = label;
  }
  iosLabel.click();
}

export function haptic(kind: HapticKind = "light") {
  if (!enabled || typeof navigator === "undefined") return;
  try {
    if (typeof navigator.vibrate === "function") {
      // Chrome refuses (and logs an error) before the first tap on the page.
      if (navigator.userActivation && !navigator.userActivation.hasBeenActive)
        return;
      navigator.vibrate(PATTERNS[kind]);
    } else if (isIOS) {
      iosTick();
    }
  } catch {
    // Feedback is a nicety; never let it break the action.
  }
}
