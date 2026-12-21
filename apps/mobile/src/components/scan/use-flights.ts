import { useEffect, useRef, useState } from "react";

import { formatAmount, toAmount } from "@/lib/format";
import { type FieldKey, useScanStore } from "@/lib/scan-store";
import { useLatest } from "@/lib/use-latest";

import { HOP_STAGGER } from "./fx";
import { type FieldGroup, prettyDate, type Rect, unionBox } from "./geometry";
import type { FieldTargets } from "./review-card";

export type FlightJob = {
  key: FieldKey;
  text: string;
  /** the photo as drawn, and the words' box on it (fractions) */
  uri: string;
  photo: Rect;
  box: readonly number[];
  to: Rect;
  align: "center" | "left";
  delay: number;
};

const ALL: FieldKey[] = ["amount", "merchant", "date"];
const all = () => ({ amount: true, merchant: true, date: true });

/**
 * Once the card has slid up, each value flies from its words on the photo
 * into its field. `photo` is where the photo sits in review.
 */
export function useFlights(
  groups: FieldGroup[],
  targets: FieldTargets,
  photo: Rect,
  reduce: boolean,
) {
  const phase = useScanStore((s) => s.phase);
  const [flights, setFlights] = useState<FlightJob[]>([]);
  const flown = useRef(false);
  const args = useLatest({ groups, photo });

  // A new scan flies again.
  const scan = useScanStore((s) => s.scan);
  const [scanWas, setScanWas] = useState(scan);
  if (scanWas !== scan) {
    setScanWas(scan);
    setFlights([]);
  }
  useEffect(() => {
    flown.current = false;
  }, [scan]);

  useEffect(() => {
    if (phase !== "review") return;
    const id = setTimeout(
      () => {
        const s = useScanStore.getState();
        if (!s.scan || flown.current) return;
        flown.current = true;
        if (reduce) return s.set({ landed: all() });
        const { groups, photo } = args.current;
        const texts: Record<FieldKey, string> = {
          amount: s.amount ? formatAmount(toAmount(s.amount)) : "",
          merchant: (
            s.ai?.merchant?.value ??
            s.scan.fields.merchant?.value ??
            s.note
          ).split(" · ")[0]!,
          date: prettyDate(s.date),
        };
        const jobs = groups.map(
          (g, i) =>
            new Promise<FlightJob | null>((resolve) => {
              const box = unionBox(s.cropWords ?? s.scan!.words, g.ids);
              const el = targets.current[g.key];
              if (!box || !el || !texts[g.key] || !s.image)
                return resolve(null);
              el.measureInWindow((x, y, w, h) =>
                resolve({
                  key: g.key,
                  text: texts[g.key],
                  uri: s.image!.uri,
                  photo,
                  box,
                  to: { x, y, w, h },
                  // The amount sits in the middle of the card, the rest left.
                  align: g.key === "amount" ? "center" : "left",
                  // Right after its words hopped (HOP_STAGGER apart).
                  delay: i * HOP_STAGGER,
                }),
              );
            }),
        );
        void Promise.all(jobs).then((list) => {
          const real = list.filter((f) => !!f);
          // Fields with nothing to fly show at once.
          s.set({
            landed: Object.fromEntries(
              ALL.filter((k) => !real.some((f) => f.key === k)).map((k) => [
                k,
                true,
              ]),
            ),
          });
          setFlights(real);
          // Whatever happens to an animation, every field shows once due.
          const last = Math.max(0, ...real.map((f) => f.delay)) + 1300;
          setTimeout(
            () => useScanStore.getState().set({ landed: all() }),
            last,
          );
        });
      },
      reduce ? 0 : 480,
    );
    return () => clearTimeout(id);
  }, [phase, reduce, targets, args]);

  const land = (key: FieldKey) =>
    useScanStore.setState((s) => ({ landed: { ...s.landed, [key]: true } }));

  return { flights, land };
}
