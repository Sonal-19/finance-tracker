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

import { SCAN_REASON } from "@/components/account-needed";
import { CropBar } from "@/components/scan/crop-bar";
import { CropEditor } from "@/components/scan/crop-editor";
import { CropFx } from "@/components/scan/crop-fx";
import { ErrorCard } from "@/components/scan/error-card";
import { Flight } from "@/components/scan/fx";
import {
  fieldGroups,
  fit,
  HEADER,
  type Rect,
} from "@/components/scan/geometry";
import { SavedOverlay, ScanHeader } from "@/components/scan/header";
import { ScanPhoto } from "@/components/scan/photo";
import { ReviewCard } from "@/components/scan/review-card";
import { useCrop } from "@/components/scan/use-crop";
import { useFlights } from "@/components/scan/use-flights";
import { useScanFlow } from "@/components/scan/use-scan-flow";
import { toAmount } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { queueAttachment } from "@/lib/outbox";
import { useSaveTransaction } from "@/lib/queries";
import { forgetReceiptImage } from "@/lib/receipt";
import { type FieldKey, useScanStore } from "@/lib/scan-store";
import { useIsGuest } from "@/lib/session";
import { playSaved } from "@/lib/sounds";
import { useColors } from "@/lib/theme";
import { useLatest } from "@/lib/use-latest";

/**
 * Receipt scan, all on the iPhone: VisionKit's document camera (or a photo),
 * Vision reads the words, the shared parser picks the total / date / shop,
 * on-device AI double-checks where it's on, and the values fly into a review
 * card. Save adds the entry with the photo attached (with an account);
 * "Edit details" opens the full form.
 * No page of its own to pick from: the AI button's menu (`openScan`) takes
 * the photo first and hands it over (`?source=handed`). Deep links
 * (`financetracker://scan`, `?source=camera|photos`) open the camera (or
 * Photos) here and close the screen when that's cancelled.
 *
 * State lives in `useScanStore`; the pieces are in `components/scan/`.
 */
export default function ScanScreen() {
  // Scanning needs an account: a guest arriving by deep link, widget or
  // quick action gets the sign-up sheet instead.
  if (useIsGuest()) return <AskForAccount />;
  return <Scanner />;
}

function AskForAccount() {
  useEffect(() => {
    router.replace({
      pathname: "/login",
      params: { mode: "signup", reason: SCAN_REASON },
    });
  }, []);
  return <View style={{ flex: 1, backgroundColor: "#000" }} />;
}

function Scanner() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const win = useWindowDimensions();
  const reduce = useReducedMotion();
  const p = useLocalSearchParams<{ source?: string; shared?: string }>();
  const guest = useIsGuest();
  const save = useSaveTransaction();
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

  // ── cropping: always fitted into the area the photo is in now ────────
  const areaRef = useLatest(reviewing ? reviewArea : readingArea);
  const cropper = useCrop(() => areaRef.current, reduce);
  const { take, read } = useScanFlow(p.source, reduce, {
    area: () => readingArea,
    autoCrop: (quad) => cropper.apply({ quad, turns: 0 }, "auto"),
    shared: p.shared,
    onCancel: () => router.back(),
  });
  const editing = useScanStore((s) => s.editing);
  const original = useScanStore((s) => s.original);
  const crop = useScanStore((s) => s.crop);
  const autoQuad = useScanStore((s) => s.autoQuad);
  /** "Read again": the cropped photo is read from the start. */
  const readAgain = () => {
    const s = useScanStore.getState();
    if (!s.image || !s.original) return;
    const img = s.image;
    if (s.original.uri !== img.uri) forgetReceiptImage(s.original.uri);
    s.set({ original: img });
    void read(img, s.source);
  };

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
    playSaved(type);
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
  /** Another photo the same way (camera or Photos); cancelling keeps
   * this one. */
  const again = () => {
    haptic("light");
    void take(useScanStore.getState().source ?? "camera");
  };

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />
      <ScanHeader onClose={close} onAgain={again} />

      {image && phase !== "pick" ? (
        <ScanPhoto style={photoStyle} groups={groups} reduce={reduce} />
      ) : null}

      {phase === "review" && original ? (
        <CropBar
          photo={toRect}
          onEdit={() => useScanStore.getState().set({ editing: true })}
          onUndo={() => void cropper.undo()}
          onReadAgain={readAgain}
        />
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
          uri={f.uri}
          photo={f.photo}
          box={f.box}
          to={f.to}
          align={f.align}
          delay={f.delay}
          onLand={() => {
            haptic("light");
            land(f.key);
          }}
        />
      ))}

      {editing && original ? (
        <CropEditor
          original={original}
          initial={crop}
          auto={autoQuad}
          onCancel={() => {
            haptic("light");
            useScanStore.getState().set({ editing: false });
          }}
          onApply={(next, view) => void cropper.apply(next, "manual", view)}
        />
      ) : null}

      <CropFx />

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
