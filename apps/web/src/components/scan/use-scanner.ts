import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { useActiveAccounts, useActiveEvent } from "@/hooks/use-accounts";
import { useActiveBooks, useBookScope } from "@/hooks/use-books";
import { type ReceiptScan, scanReceipt } from "@/hooks/use-receipt-scan";
import { useSaveTransaction } from "@/hooks/use-transactions";
import { ApiError } from "@/lib/api";
import { fromAmount, toAmount, todayStr } from "@/lib/format";
import { useScanStore } from "@/stores/scan-store";
import { useTxnSheet } from "@/stores/txn-sheet-store";

import type { Crop, CropView } from "./crop-editor";
import { revealTargets } from "./reveal-targets";
import type { ScanForm } from "./review-card";
import {
  type AppliedCrop,
  applyCrop as applyCropFx,
  type Original,
  type ScanCtx,
  turnUpright as turnUprightFx,
  undoCrop as undoCropFx,
} from "./scan-animations";
import { ScanFx } from "./scan-fx";
import { prepareImage } from "./scan-image";
import { useAutoCrop } from "./use-auto-crop";
import { useOverlayListeners } from "./use-overlay-listeners";

export type Step = "pick" | "reading" | "reveal" | "review" | "error";

export const HINTS = [
  "Reading your receipt…",
  "Finding the total…",
  "Looking for the date…",
  "Working out what it was for…",
];

/** Everything the receipt scanner does; the overlay (receipt-scanner.tsx)
 * only lays it out. */
export function useScanner() {
  const { open, session, file: handed, close } = useScanStore();
  const openNew = useTxnSheet((s) => s.openNew);
  const { defaultAccount } = useActiveAccounts();
  const activeEvent = useActiveEvent();
  const { defaultBook } = useActiveBooks();
  const scope = useBookScope();
  const save = useSaveTransaction();

  const [step, setStep] = useState<Step>("pick");
  const [file, setFile] = useState<File | null>(null);
  const [ratio, setRatio] = useState(0.75);
  const [photo, setPhoto] = useState<string | null>(null);
  const [imgReady, setImgReady] = useState(false);
  const [scan, setScan] = useState<ReceiptScan | null>(null);
  const [error, setError] = useState<{
    message: string;
    offline: boolean;
  } | null>(null);
  const [landed, setLanded] = useState<Set<string>>(new Set());
  const [hint, setHint] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [form, setForm] = useState<ScanForm | null>(null);
  /** The photo as first read, before any crop; crops always start from it. */
  const [original, setOriginal] = useState<Original | null>(null);
  const [crop, setCrop] = useState<AppliedCrop | null>(null);
  const [cropping, setCropping] = useState(false);
  const [cropError, setCropError] = useState(false);
  const [cropAnimating, setCropAnimating] = useState(false);
  /** Turning a sideways/upside-down photo upright (the OCR said how). */
  const [turning, setTurning] = useState(false);
  const [turned, setTurned] = useState(false);
  const autoTried = useRef(false);

  const cameraInput = useRef<HTMLInputElement>(null);
  const galleryInput = useRef<HTMLInputElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const fxRef = useRef<ScanFx | null>(null);
  const runRef = useRef(0);
  const refs = {
    amount: useRef<HTMLInputElement>(null),
    note: useRef<HTMLInputElement>(null),
    date: useRef<HTMLDivElement>(null),
    category: useRef<HTMLButtonElement>(null),
    account: useRef<HTMLDivElement>(null),
  };

  const reset = useCallback(() => {
    runRef.current++;
    fxRef.current?.destroy();
    fxRef.current = null;
    setStep("pick");
    setFile(null);
    setPhoto((p) => {
      if (p) URL.revokeObjectURL(p);
      return null;
    });
    setImgReady(false);
    setScan(null);
    setError(null);
    setLanded(new Set());
    setForm(null);
    setOriginal(null);
    setCrop(null);
    setCropping(false);
    setCropError(false);
    setTurning(false);
    setTurned(false);
    autoTried.current = false;
  }, []);

  /** Shows and attaches `next` in place of the current photo. */
  const swapPhoto = useCallback((next: File, nextRatio: number) => {
    setFile(next);
    setRatio(nextRatio);
    setPhoto((p) => {
      if (p) URL.revokeObjectURL(p);
      return URL.createObjectURL(next);
    });
  }, []);

  // Refs and setters only: stable for the scanner's lifetime.
  const ctx = useMemo<ScanCtx>(
    () => ({
      runRef,
      imgRef,
      frameRef,
      fxRef,
      swapPhoto,
      setFile,
      setRatio,
      setPhoto,
      setCrop,
      setCropError,
      setCropping,
      setCropAnimating,
      setTurning,
      setTurned,
    }),
    [swapPhoto],
  );

  const applyCrop = useCallback(
    async (next: Crop, how: "auto" | "manual", view?: CropView) => {
      if (original) await applyCropFx(ctx, original, next, how, view);
    },
    [ctx, original],
  );

  const undoCrop = async () => {
    if (original && crop) await undoCropFx(ctx, original, crop);
  };

  /** Reads the cropped photo again (counts towards the daily scan limit). */
  const rescan = async () => {
    if (!file) return;
    const run = ++runRef.current;
    setStep("reading");
    setLanded(new Set());
    setScan(null);
    // A fresh sweep over the cropped photo (the effect below rebuilds it).
    fxRef.current?.destroy();
    fxRef.current = null;
    try {
      const result = await scanReceipt(file);
      if (run !== runRef.current) return;
      if (result.turns) {
        await turnUpright(file, result.turns, run).catch(() => null);
        if (run !== runRef.current) return;
      }
      setScan(result);
      setStep("reveal");
    } catch (e) {
      if (run !== runRef.current) return;
      const offline = e instanceof ApiError && e.status === 0;
      setError({ message: (e as Error).message, offline });
      setStep("error");
    }
  };

  const turnUpright = useCallback(
    (src: File, turns: number, run: number) =>
      turnUprightFx(ctx, src, turns, run),
    [ctx],
  );

  const start = useCallback(
    async (raw: File) => {
      reset();
      const run = ++runRef.current;
      let prepared: File;
      let preparedRatio: number;
      try {
        const p = await prepareImage(raw);
        prepared = p.file;
        preparedRatio = p.ratio;
        setRatio(p.ratio);
      } catch {
        setError({
          message: "Couldn't open that photo. Try a JPG or PNG.",
          offline: false,
        });
        setStep("error");
        return;
      }
      if (run !== runRef.current) return;
      setFile(prepared);
      setPhoto(URL.createObjectURL(prepared));
      setStep("reading");
      if (!navigator.onLine) {
        setError({ message: "Scanning needs a connection.", offline: true });
        setStep("error");
        return;
      }
      try {
        const result = await scanReceipt(prepared);
        if (run !== runRef.current) return;
        let upright = { file: prepared, ratio: preparedRatio };
        if (result.turns) {
          const up = await turnUpright(prepared, result.turns, run).catch(
            () => null,
          );
          if (run !== runRef.current) return;
          if (up) upright = up;
        }
        setOriginal({ ...upright, words: result.words });
        setScan(result);
        setStep("reveal");
      } catch (e) {
        if (run !== runRef.current) return;
        const offline = e instanceof ApiError && e.status === 0;
        setError({ message: (e as Error).message, offline });
        setStep("error");
      }
    },
    [reset, turnUpright],
  );

  // Every open starts fresh; a handed-over file (paste/drop) goes straight in.
  useEffect(() => {
    if (!open) return;
    if (handed) void start(handed);
    else reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, session]);

  useOverlayListeners(open, close, start);

  useEffect(() => () => fxRef.current?.destroy(), []);
  useEffect(() => {
    if (!open) reset();
  }, [open, reset]);

  // Rotating hints while Google reads it.
  useEffect(() => {
    if (step !== "reading") return;
    setHint(0);
    const t = setInterval(() => setHint((h) => (h + 1) % HINTS.length), 1400);
    return () => clearInterval(t);
  }, [step]);

  // The sweep starts as soon as the photo is on screen.
  useEffect(() => {
    if (!imgReady || !canvasRef.current || !imgRef.current || fxRef.current)
      return;
    fxRef.current = new ScanFx(canvasRef.current, imgRef.current);
    if (step === "reading") fxRef.current.scan();
  }, [imgReady, step]);

  // The words are back: fill the form (ghosted) and fly the words into it.
  useEffect(() => {
    if (step !== "reveal" || !scan || !imgReady) return;
    const fallbackAccount = defaultAccount?.id ?? null;
    setForm({
      type: scan.type,
      currency: scan.currency,
      amount: scan.amount ? String(fromAmount(scan.amount.value)) : "",
      date: scan.date?.value ?? todayStr(),
      note: scan.note,
      categoryId: scan.category?.id ?? null,
      accountId: scan.account?.id ?? fallbackAccount,
    });
    const words = scan.words;
    const targets = revealTargets(scan, refs);
    let cancelled = false;
    // One frame so the card is laid out before measuring where words go.
    const raf = requestAnimationFrame(() => {
      const fx = fxRef.current;
      const land = (key: string) =>
        !cancelled && setLanded((s) => new Set(s).add(key));
      const finish = () => !cancelled && setStep("review");
      if (!fx) {
        for (const t of targets) land(t.key);
        finish();
        return;
      }
      fx.reveal(words, targets, land).then(finish);
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, scan, imgReady]);

  useAutoCrop(step === "review", original, runRef, autoTried, applyCrop);

  const amount = toAmount(Number(form?.amount ?? 0));
  const valid = !!form && amount > 0 && form.categoryId !== null && !!form.date;
  const shown = (key: string) => step === "review" || landed.has(key);

  const saveNow = () => {
    if (!form || !valid || form.categoryId === null || !file) return;
    save.mutate(
      {
        files: [file],
        type: form.type,
        amount,
        currency: form.currency,
        categoryId: form.categoryId,
        date: form.date,
        ...(form.accountId && { accountId: form.accountId }),
        ...((scope.bookId ?? defaultBook?.id) && {
          bookId: (scope.bookId ?? defaultBook?.id)!,
        }),
        eventId: activeEvent?.id ?? null,
        note: form.note.trim() || null,
      },
      { onSuccess: close },
    );
  };

  /** Everything into the full form (more fields, or no category yet). */
  const moreOptions = () => {
    const f = form;
    close();
    openNew(f?.type ?? "debit", {
      ...(f && amount > 0 && { amount }),
      ...(f?.currency && { currency: f.currency }),
      ...(f?.note && { note: f.note }),
      ...(f?.categoryId && { categoryId: f.categoryId }),
      ...(f?.date && { date: f.date }),
      ...(f?.accountId && { accountId: f.accountId }),
      ...(file && { files: [file] }),
    });
  };

  return {
    open,
    close,
    step,
    file,
    ratio,
    photo,
    scan,
    error,
    hint,
    dragging,
    setDragging,
    form,
    setForm,
    original,
    crop,
    cropping,
    setCropping,
    cropError,
    cropAnimating,
    turning,
    turned,
    cameraInput,
    galleryInput,
    canvasRef,
    imgRef,
    frameRef,
    fxRef,
    refs,
    setImgReady,
    reset,
    start,
    rescan,
    applyCrop,
    undoCrop,
    amount,
    valid,
    shown,
    saving: save.isPending,
    saveNow,
    moreOptions,
  };
}
