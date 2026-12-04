import { router, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { type ComponentRef, useEffect, useMemo, useRef } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Flight } from "@/components/scan/fx";
import {
  fieldGroups,
  fit,
  HEADER,
  type Rect,
} from "@/components/scan/geometry";
import { SavedOverlay, ScanHeader } from "@/components/scan/header";
import { ScanPhoto } from "@/components/scan/photo";
import { ErrorCard, Picker } from "@/components/scan/picker";
import { ReviewCard } from "@/components/scan/review-card";
import { useFlights } from "@/components/scan/use-flights";
import { useScanFlow } from "@/components/scan/use-scan-flow";
import { toAmount } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { queueAttachment } from "@/lib/outbox";
import { useSaveTransaction } from "@/lib/queries";
import { forgetReceiptImage } from "@/lib/receipt";
import { type FieldKey, useScanStore } from "@/lib/scan-store";
import { useIsGuest } from "@/lib/session";
import { useColors } from "@/lib/theme";

/**
 * Receipt scan, all on the iPhone: VisionKit's document camera (or a photo),
 * Vision reads the words, the shared parser picks the total / date / shop,
 * on-device AI double-checks where it's on, and the values fly into a review
 * card. Save adds the entry with the photo attached (with an account);
 * "Edit details" opens the full form.
 * `financetracker://scan` opens on the picker; `?source=camera|photos`
 * goes straight to one.
 *
 * State lives in `useScanStore`; the pieces are in `components/scan/`.
 */
export default function ScanScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const win = useWindowDimensions();
  const reduce = useReducedMotion();
  const p = useLocalSearchParams<{ source?: string }>();
  const guest = useIsGuest();
  const save = useSaveTransaction();
  const take = useScanFlow(p.source, reduce);

  const phase = useScanStore((s) => s.phase);
  const image = useScanStore((s) => s.image);
  const scan = useScanStore((s) => s.scan);
  const ai = useScanStore((s) => s.ai);
  const type = scan?.fields.type ?? "debit";
  const tint = type === "credit" ? c.income : c.expense;

  // ── layout: photo big while reading, above the card when reviewing ──
  const cardH = Math.min(win.height * 0.6, 520);
  const top = insets.top + HEADER;
  const readingArea: Rect = {
    x: 20,
    y: top + 8,
    w: win.width - 40,
    h: win.height - top - insets.bottom - 120,
  };
  const reviewArea: Rect = {
    x: 20,
    y: top + 4,
    w: win.width - 40,
    h: win.height - top - cardH - 20,
  };
  const fromRect = image ? fit(image, readingArea) : readingArea;
  const toRect = image ? fit(image, reviewArea) : reviewArea;
  const reviewing = phase === "review" || phase === "saved";

  const t = useSharedValue(0);
  useEffect(() => {
    t.value = reviewing
      ? reduce
        ? withTiming(1, { duration: 200 })
        : withSpring(1, { damping: 18, stiffness: 140 })
      : 0;
  }, [reviewing, reduce, t]);
  const photoStyle = useAnimatedStyle(() => ({
    left: fromRect.x + (toRect.x - fromRect.x) * t.value,
    top: fromRect.y + (toRect.y - fromRect.y) * t.value,
    width: fromRect.w + (toRect.w - fromRect.w) * t.value,
    height: fromRect.h + (toRect.h - fromRect.h) * t.value,
  }));
  const cardStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: (1 - t.value) * (cardH + insets.bottom + 40) }],
  }));

  // ── the values flying from the photo into the card ──────────────────
  const groups = useMemo(
    () => fieldGroups(scan, ai, { amount: tint, merchant: c.primary }),
    [scan, ai, tint, c.primary],
  );
  const targets = useRef<Record<FieldKey, ComponentRef<typeof View> | null>>({
    amount: null,
    merchant: null,
    date: null,
  });
  const { flights, land } = useFlights(groups, targets, toRect, reduce);

  // ── saving ───────────────────────────────────────────────────────────
  const close = () => {
    haptic("light");
    router.back();
  };
  const submit = () => {
    const s = useScanStore.getState();
    const paise = toAmount(s.amount);
    if (paise <= 0 || !s.categoryId || !s.image) {
      haptic("warning");
      return;
    }
    const id = save.save({
      type,
      amount: paise,
      categoryId: s.categoryId,
      accountId: s.accountId ?? undefined,
      date: s.date,
      note: s.note.trim() || null,
    });
    if (id !== null) {
      s.set({ kept: true });
      queueAttachment(id, s.image.uri);
    }
    s.set({ phase: "saved" });
    setTimeout(() => router.back(), reduce ? 500 : 900);
  };
  const editDetails = () => {
    haptic("tap");
    const s = useScanStore.getState();
    if (!guest) s.set({ kept: true });
    router.replace({
      pathname: "/add",
      params: {
        type,
        amount: s.amount,
        note: s.note,
        date: s.date,
        ...(s.categoryId ? { categoryId: String(s.categoryId) } : {}),
        ...(s.accountId ? { accountId: String(s.accountId) } : {}),
        ...(s.image && !guest ? { receipt: s.image.uri } : {}),
      },
    });
  };
  /** Back to the picker: camera or a photo. */
  const again = () => {
    haptic("light");
    const { image, kept } = useScanStore.getState();
    if (image && !kept) forgetReceiptImage(image.uri);
    useScanStore.getState().reset();
  };

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />
      <ScanHeader onClose={close} onAgain={again} />

      {phase === "pick" ? <Picker onTake={(from) => void take(from)} /> : null}

      {image && phase !== "pick" ? (
        <ScanPhoto style={photoStyle} groups={groups} reduce={reduce} />
      ) : null}

      {phase === "error" ? (
        <ErrorCard onTake={(from) => void take(from)} />
      ) : null}

      {scan && image ? (
        <Animated.View
          pointerEvents={reviewing ? "auto" : "none"}
          style={[
            styles.card,
            {
              height: cardH + insets.bottom,
              paddingBottom: insets.bottom,
              backgroundColor: c.background,
            },
            cardStyle,
          ]}
        >
          <ReviewCard
            targets={targets}
            tint={tint}
            reduce={reduce}
            onSave={submit}
            onEdit={editDetails}
          />
        </Animated.View>
      ) : null}

      {flights.map((f) => (
        <Flight
          key={f.key}
          text={f.text}
          from={f.from}
          to={f.to}
          delay={f.delay}
          onLand={() => {
            haptic("light");
            land(f.key);
          }}
        />
      ))}

      {phase === "saved" ? <SavedOverlay tint={tint} reduce={reduce} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#000" },
  card: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    overflow: "hidden",
  },
});
