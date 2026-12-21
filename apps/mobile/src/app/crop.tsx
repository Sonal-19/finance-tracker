import type { Quad } from "$/lib/utils/crop";
import { useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image as RNImage,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { CropEditor } from "@/components/scan/crop-editor";
import { CropPlayer } from "@/components/scan/crop-fx";
import { fit, type Rect } from "@/components/scan/geometry";
import type { CropView } from "@/components/scan/use-crop";
import {
  attachmentsKey,
  downloadForCrop,
  replaceAttachment,
} from "@/lib/attachments";
import { haptic } from "@/lib/haptics";
import { cropRequest, settleCrop } from "@/lib/photo-crop";
import { cropReceipt, detectPaper, forgetReceiptImage } from "@/lib/receipt";
import type { CropJob } from "@/lib/scan-store";

import type { ReceiptImage } from "../../modules/ft-native";

const corners = (r: Rect): CropJob["to"] => [
  [r.x, r.y],
  [r.x + r.w, r.y],
  [r.x + r.w, r.y + r.h],
  [r.x, r.y + r.h],
];

const sizeOf = (uri: string) =>
  new Promise<{ width: number; height: number }>((resolve, reject) =>
    RNImage.getSize(uri, (width, height) => resolve({ width, height }), reject),
  );

let jobs = 0;

/**
 * Crops an attachment photo with the scan screen's own editor and
 * animation (`components/scan/crop-editor.tsx`, `crop-fx.tsx`), so a bill
 * cropped here looks and moves the same as one cropped after a scan.
 * Opened by `cropLocalPhoto` / `cropSavedPhoto` (`lib/photo-crop.ts`) with
 * `?key=`; a saved photo is downloaded, cropped and replaced on the server.
 */
export default function CropScreen() {
  const { key = "" } = useLocalSearchParams<{ key: string }>();
  const [request] = useState(() => cropRequest(key));
  const qc = useQueryClient();
  const reduce = useReducedMotion();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const square = request?.kind === "local" && !!request.square;

  const [image, setImage] = useState<ReceiptImage | null>(null);
  const [auto, setAuto] = useState<Quad | null>(null);
  const [editing, setEditing] = useState(true);
  const [job, setJob] = useState<CropJob | null>(null);
  /** the cropped photo, where it lands; hidden while the animation stands in */
  const [result, setResult] = useState<{
    img: ReceiptImage;
    rect: Rect;
  } | null>(null);
  const [shown, setShown] = useState(false);
  const [saving, setSaving] = useState(false);
  /** files this screen made, dropped when it closes (unless handed back) */
  const temp = useRef<string[]>([]);
  const kept = useRef<string | null>(null);

  // Whatever happens, the caller hears back once and temp files go.
  useEffect(
    () => () => {
      settleCrop(key, null);
      for (const u of temp.current)
        if (u !== kept.current) forgetReceiptImage(u);
    },
    [key],
  );

  const close = () => {
    if (router.canGoBack()) router.back();
  };

  useEffect(() => {
    if (!request) return close();
    let live = true;
    (async () => {
      try {
        let img: ReceiptImage;
        if (request.kind === "local") {
          const { width: w, height: h } = await sizeOf(request.uri);
          img = { uri: request.uri, width: w, height: h, size: 0 };
        } else {
          img = await downloadForCrop(request.attachment);
          temp.current.push(img.uri);
        }
        if (!live) return;
        setImage(img);
        if (square) return;
        const q = await detectPaper(img.uri);
        if (live) setAuto(q);
      } catch (e) {
        haptic("error");
        Alert.alert("Couldn't open the photo", (e as Error).message);
        close();
      }
    })();
    return () => {
      live = false;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /** Where the cropped photo settles: centred, clear of the notch. */
  const landing = (img: ReceiptImage) =>
    fit(img, {
      x: 24,
      y: insets.top + 56,
      w: width - 48,
      h: height - insets.top - insets.bottom - 112,
    });

  const apply = async (next: { quad: Quad; turns: number }, view: CropView) => {
    if (!image || !request) return;
    let out: ReceiptImage;
    try {
      out = await cropReceipt(image, next.quad, next.turns);
    } catch {
      haptic("error");
      Alert.alert("Couldn't crop the photo");
      return close();
    }
    temp.current.push(out.uri);

    // A saved photo goes up while the animation plays.
    const saved =
      request.kind === "saved"
        ? replaceAttachment(request.attachment.id, out.uri).then(
            () => null,
            (e: Error) => e,
          )
        : Promise.resolve(null);

    const finish = async () => {
      if (request.kind === "local") {
        kept.current = out.uri;
        settleCrop(key, out.uri);
        haptic("success");
        return close();
      }
      setSaving(true);
      const error = await saved;
      if (error) {
        haptic("error");
        Alert.alert("Couldn't save the crop", error.message);
        return close();
      }
      await qc.invalidateQueries({
        queryKey: attachmentsKey(request.txnId, request.owner),
      });
      void qc.invalidateQueries({ queryKey: ["transactions"] });
      settleCrop(key, true);
      haptic("success");
      close();
    };

    const rect = landing(out);
    if (reduce) {
      setEditing(false);
      setResult({ img: out, rect });
      setShown(true);
      setTimeout(() => void finish(), 350);
      return;
    }
    setJob({
      id: ++jobs,
      kind: "manual",
      layer: out,
      from: view.corners,
      to: corners(rect),
      ghost: { uri: image.uri, rect: view.rect, turns: next.turns, radius: 0 },
      backdrop: true,
      commit: () => {
        setEditing(false);
        setResult({ img: out, rect });
      },
      done: () => {
        setShown(true);
        setJob(null);
        // A beat on the result, then back where it came from.
        setTimeout(() => void finish(), 380);
      },
    });
  };

  return (
    <View style={styles.root}>
      {result ? (
        <Image
          source={{ uri: result.img.uri }}
          contentFit="fill"
          style={{
            position: "absolute",
            left: result.rect.x,
            top: result.rect.y,
            width: result.rect.w,
            height: result.rect.h,
            opacity: shown ? 1 : 0,
          }}
        />
      ) : null}
      {saving ? (
        <View style={[styles.saving, { bottom: insets.bottom + 18 }]}>
          <ActivityIndicator color="#fff" />
          <Text style={styles.savingText}>Saving…</Text>
        </View>
      ) : null}
      {!image ? (
        <View style={styles.center}>
          <ActivityIndicator color="#fff" />
        </View>
      ) : editing ? (
        <CropEditor
          original={image}
          initial={null}
          auto={auto}
          square={square}
          onCancel={close}
          onApply={(next, view) => void apply(next, view)}
        />
      ) : null}
      {job ? <CropPlayer job={job} onReveal={() => setShown(true)} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#0a0a0a" },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  saving: {
    position: "absolute",
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.12)",
  },
  savingText: { color: "#fff", fontSize: 14, fontWeight: "600" },
});
