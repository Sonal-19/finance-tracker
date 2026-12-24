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

const cameraMessage = (e: unknown) => {
  const text = message(e, "Couldn't open the camera");
  return /AVFoundationErrorDomain/.test(text)
    ? "SpentOwl can't use the camera. Allow it in Settings, or choose a photo."
    : text;
};

let turnIds = 0;

export function useScanFlow(
  source: string | undefined,
  reduce: boolean,
  opts: {
    area: () => Rect;
    autoCrop: (quad: Quad) => Promise<void>;
    shared?: string;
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
          error: cameraMessage(e),
        });
        return true;
      }
    },
    [read, store],
  );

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

  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    store.getState().reset();
    prewarmAI();
    const handed = takeHandedPhoto();
    if (handed) {
      void read(handed.image, handed.from);
      return;
    }
    if (useOutbox.getState().hydrated) sweepReceiptImages();
    setTimeout(async () => {
      if (shared) return void readShared(shared);
      const got = await take(source === "photos" ? "photos" : "camera");
      if (!got) optsRef.current.onCancel();
    }, 450);
  }, [source, shared, take, read, store]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(
    () => () => {
      forgetPhotos();
      store.getState().reset();
    },
    [store],
  );

  // Keyed on the scan alone: a phase change mustn't cancel the run.
  const scan = useScanStore((s) => s.scan);
  useEffect(() => {
    if (!scan) return;
    let live = true;
    haptic("medium");
    void (async () => {
      await wait(reduce ? 300 : 1100);
      if (!live) return;
      // Never trim to the text alone: a screenshot would lose its lines without text.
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

export function forgetPhotos() {
  const { image, original, kept } = useScanStore.getState();
  const uris = new Set([image?.uri, original?.uri].filter((u) => !!u));
  if (kept && image) uris.delete(image.uri);
  for (const uri of uris) if (uri) forgetReceiptImage(uri);
}
