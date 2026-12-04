import { useCallback, useEffect, useRef } from "react";
import { haptic } from "@/lib/haptics";
import { useOutbox } from "@/lib/outbox";
import { useAccounts, useCategories } from "@/lib/queries";
import {
  aiStatus,
  canUseCamera,
  forgetReceiptImage,
  pickReceiptPhoto,
  prewarmAI,
  readOnDevice,
  refineWithAI,
  scanWithCamera,
  sweepReceiptImages,
} from "@/lib/receipt";
import { useScanStore } from "@/lib/scan-store";
import type { ReceiptImage } from "../../../modules/ft-native";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const message = (e: unknown, fallback: string) =>
  e instanceof Error ? e.message : fallback;

/**
 * The scan's steps: photo → on-device reading → (AI check) → review.
 * Everything lands in `useScanStore`; returns `take` for the buttons.
 */
export function useScanFlow(source: string | undefined, reduce: boolean) {
  const cats = useCategories();
  const accounts = useAccounts();
  const store = useScanStore;

  const read = useCallback(
    async (img: ReceiptImage) => {
      store.getState().reset(img);
      haptic("light");
      try {
        const [s] = await Promise.all([
          readOnDevice(img, cats.data ?? [], accounts.data?.accounts ?? []),
          // Long enough for the sweep to be seen, even when Vision is quick.
          wait(reduce ? 0 : 900),
        ]);
        if (store.getState().image !== img) return;
        if (!s.words.length) {
          store.getState().set({
            phase: "error",
            error: "No text found. Try again with the whole receipt in view.",
          });
          haptic("warning");
          return;
        }
        store.getState().fill(s);
      } catch (e) {
        store.getState().set({
          phase: "error",
          error: message(e, "Couldn't read that photo"),
        });
        haptic("error");
      }
    },
    [cats.data, accounts.data, reduce, store],
  );

  // Cancelling the camera or Photos leaves the screen as it was: the
  // picker (camera or a photo) when nothing was taken yet.
  const take = useCallback(
    async (from: "camera" | "photos") => {
      try {
        const img = await (from === "camera"
          ? scanWithCamera()
          : pickReceiptPhoto());
        const { image, kept } = store.getState();
        if (img) {
          if (image && !kept) forgetReceiptImage(image.uri);
          void read(img);
        }
      } catch (e) {
        store.getState().set({
          phase: "error",
          error: message(e, "Couldn't open the camera"),
        });
      }
    },
    [read, store],
  );

  // Fresh state on the picker (scan with the camera or choose a photo).
  // Only a deep link that asks for one (`?source=camera|photos`, Shortcuts,
  // the FAB's long press) opens it straight away.
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    store.getState().reset();
    prewarmAI();
    // Only when the outbox is loaded, or a queued photo could look orphaned.
    if (useOutbox.getState().hydrated) sweepReceiptImages();
    // After the modal has finished sliding in, or UIKit won't present.
    setTimeout(() => {
      if (source === "photos") void take("photos");
      else if (source === "camera" && canUseCamera()) void take("camera");
    }, 450);
  }, [source, take, store]);

  // A photo nobody saved doesn't stay on the phone.
  useEffect(
    () => () => {
      const { image, kept } = store.getState();
      if (image && !kept) forgetReceiptImage(image.uri);
      store.getState().reset();
    },
    [store],
  );

  // found → AI check → review. Keyed on the scan alone: a phase change
  // mustn't cancel the run.
  const scan = useScanStore((s) => s.scan);
  useEffect(() => {
    if (!scan) return;
    let live = true;
    haptic("medium");
    void (async () => {
      await wait(reduce ? 300 : 1100);
      if (!live) return;
      if (aiStatus() === "available") {
        store.getState().set({ phase: "thinking" });
        const patch = await refineWithAI(scan, cats.data ?? []);
        if (!live) return;
        if (patch) {
          store.getState().applyAi(patch);
          if (Object.keys(patch).length) haptic("light");
        }
        await wait(reduce ? 0 : 450);
        if (!live) return;
      }
      store.getState().set({ phase: "review" });
    })();
    return () => {
      live = false;
    };
  }, [scan]); // eslint-disable-line react-hooks/exhaustive-deps

  return take;
}
