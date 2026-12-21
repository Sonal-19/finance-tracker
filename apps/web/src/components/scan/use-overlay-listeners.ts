import { useEffect } from "react";

import { pushBackHandler } from "@/lib/back-stack";

import { pickImage } from "./scan-image";

/** While the scanner is open: back button / Esc close it, and a pasted
 * screenshot starts a scan. */
export function useOverlayListeners(
  open: boolean,
  close: () => void,
  start: (f: File) => Promise<void>,
) {
  // Back button / Esc close the overlay.
  useEffect(() => {
    if (!open) return;
    const release = pushBackHandler(close);
    const onKey = (e: KeyboardEvent) => {
      if (
        e.key === "Escape" &&
        !document.querySelector("[data-radix-popper-content-wrapper]")
      )
        close();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      release();
      window.removeEventListener("keydown", onKey);
    };
  }, [open, close]);

  // Paste a screenshot anywhere while the overlay is open.
  useEffect(() => {
    if (!open) return;
    const onPaste = (e: ClipboardEvent) => {
      const f = pickImage(e.clipboardData?.items);
      if (f) {
        e.preventDefault();
        void start(f);
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [open, start]);
}
