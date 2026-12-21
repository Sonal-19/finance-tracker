import {
  AUTO_CROP_BELOW,
  coverage,
  FULL,
  pickQuad,
  type Quad,
} from "$/lib/utils/crop";
import { useCallback, useEffect, useRef } from "react";

import { haptic } from "@/lib/haptics";
import { useOutbox } from "@/lib/outbox";
import { useAccounts, useCategories } from "@/lib/queries";
import {
  aiStatus,
  canUseCamera,
  cropReceipt,
  detectPaper,
  forgetReceiptImage,
  pickReceiptPhoto,
  prewarmAI,
  readOnDevice,
  refineWithAI,
  scanWithCamera,
  sweepReceiptImages,
  uprightTurns,
} from "@/lib/receipt";
import { takeHandedPhoto, useScanStore } from "@/lib/scan-store";
import { takeSharedReceipt } from "@/lib/share-in";
import { useLatest } from "@/lib/use-latest";

import type { ReceiptImage } from "../../../modules/ft-native";
import { fit, type Rect } from "./geometry";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const message = (e: unknown, fallback: string) =>
  e instanceof Error ? e.message : fallback;

let turnIds = 0;

/**
 * The scan's steps: photo → turned upright (when it was sideways or upside
 * down) → on-device reading → auto-crop (when the bill is clearly smaller
 * than the photo) → (AI check) → review. Everything lands in
 * `useScanStore`; returns `take` for "Scan again" and `read` for "Read again".
 * `area` is where the photo sits while it's read; `autoCrop` plays a crop.
 */
export function useScanFlow(
  source: string | undefined,
  reduce: boolean,
  opts: {
    area: () => Rect;
    autoCrop: (quad: Quad) => Promise<void>;
    /** A photo shared from another app, read at once. */
    shared?: string;
    /** Opened on the camera / Photos and nothing was picked. */
    onCancel: () => void;
  },
) {
  const shared = opts.shared;
  const cats = useCategories();
  const accounts = useAccounts();
  const store = useScanStore;
  const optsRef = useLatest(opts);

  const read = useCallback(
    async (first: ReceiptImage, from: "camera" | "photos" | null = null) => {
      store.getState().reset(first);
      store.getState().set({ source: from });
      haptic("light");
      let img = first;
      try {
        // Sideways or upside down: turn it upright before reading, and let
        // the photo swing round to it.
        const turns = await uprightTurns(img.uri);
        if (store.getState().original !== first) return;
        if (turns) {
          store.getState().set({ phase: "turning" });
          const up = await cropReceipt(img, FULL, turns);
          if (store.getState().original !== first) {
            forgetReceiptImage(up.uri);
            return;
          }
          const area = optsRef.current.area();
          const was = fit(img, area);
          const now = fit(up, area);
          forgetReceiptImage(img.uri);
          img = up;
          store.getState().set({
            image: up,
            original: up,
            phase: "reading",
            upright: {
              id: ++turnIds,
              turns,
              k: turns % 2 ? was.w / now.h : was.w / now.w,
            },
          });
          haptic("medium");
          await wait(reduce ? 0 : 600);
        }
        const [s, paper] = await Promise.all([
          readOnDevice(img, cats.data ?? [], accounts.data?.accounts ?? []),
          detectPaper(img.uri),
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
        const pick = pickQuad(paper, s.words, img.width, img.height);
        store.getState().set({
          autoQuad: pick?.quad ?? null,
          autoPaper: pick?.from === "paper",
        });
      } catch (e) {
        store.getState().set({
          phase: "error",
          error: message(e, "Couldn't read that photo"),
        });
        haptic("error");
      }
    },
    [cats.data, accounts.data, reduce, store, optsRef],
  );

  // Cancelling the camera or Photos leaves the screen as it was (the photo
  // being reviewed, or the error). Says whether a photo came back.
  const take = useCallback(
    async (from: "camera" | "photos") => {
      try {
        const img = await (from === "camera" && canUseCamera()
          ? scanWithCamera()
          : pickReceiptPhoto());
        if (!img) return false;
        forgetPhotos();
        void read(img, from);
        return true;
      } catch (e) {
        store.getState().set({
          phase: "error",
          error: message(e, "Couldn't open the camera"),
        });
        return true;
      }
    },
    [read, store],
  );

  /** A photo shared from another app (`?shared=`, `lib/share-in.ts`). */
  const readShared = async (name: string) => {
    try {
      const img = await takeSharedReceipt(name);
      if (img) return void read(img, "photos");
      store.getState().set({
        phase: "error",
        error: "That photo isn't here any more. Share it again.",
      });
    } catch (e) {
      store.getState().set({
        phase: "error",
        error: message(e, "Couldn't read that photo"),
      });
    }
  };

  // There's no page to pick from: the photo was usually taken before the
  // screen opened (`openScan` hands it over). A deep link (widget, Control
  // Center, Siri, a tile or launcher shortcut: `?source=camera|photos`)
  // opens the camera or Photos here, and cancelling it closes the screen.
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    store.getState().reset();
    prewarmAI();
    const handed = takeHandedPhoto();
    if (handed) {
      // No sweep now: it would delete this photo too (the next scan sweeps).
      void read(handed.image, handed.from);
      return;
    }
    // Only when the outbox is loaded, or a queued photo could look orphaned.
    if (useOutbox.getState().hydrated) sweepReceiptImages();
    // After the modal has finished sliding in, or UIKit won't present.
    setTimeout(async () => {
      if (shared) return void readShared(shared);
      const got = await take(source === "photos" ? "photos" : "camera");
      if (!got) optsRef.current.onCancel();
    }, 450);
  }, [source, shared, take, read, store]); // eslint-disable-line react-hooks/exhaustive-deps

  // A photo nobody saved doesn't stay on the phone.
  useEffect(
    () => () => {
      forgetPhotos();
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
      // Trim the photo to the bill when its paper was found and is clearly
      // smaller than the photo. Not after the document camera (it already
      // did), and never to the text alone: on a screenshot (a payment app's
      // receipt) that box is off-centre or tilted by stray words, and the
      // photo is better left whole. "Adjust" still offers it.
      const { autoQuad, autoPaper, source: from } = store.getState();
      if (
        autoQuad &&
        autoPaper &&
        from !== "camera" &&
        coverage(autoQuad) < AUTO_CROP_BELOW
      ) {
        store.getState().set({ phase: "cropping" });
        await optsRef.current.autoCrop(autoQuad);
        if (!live) return;
        await wait(reduce ? 0 : 250);
        if (!live) return;
      }
      if (aiStatus() === "available") {
        store.getState().set({ phase: "thinking" });
        const patch = await refineWithAI(
          scan,
          cats.data ?? [],
          undefined,
          store.getState().image?.uri,
        );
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

  return { take, read };
}

/** Deletes this scan's photos from the phone, except one saved with an entry. */
export function forgetPhotos() {
  const { image, original, kept } = useScanStore.getState();
  const uris = new Set([image?.uri, original?.uri].filter((u) => !!u));
  if (kept && image) uris.delete(image.uri);
  for (const uri of uris) if (uri) forgetReceiptImage(uri);
}
