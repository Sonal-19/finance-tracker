import { router } from "expo-router";
import { useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Segmented } from "@/components/native/segmented";
import { CARD_H, CARD_W, type CardRef } from "@/components/share-card";
import { SheetHeader } from "@/components/ui";
import { haptic } from "@/lib/haptics";
import { IOS } from "@/lib/platform";
import { useMe } from "@/lib/queries";
import { useSharePrefs } from "@/lib/share-prefs";
import { snapshot } from "@/lib/snapshot";
import {
  paletteFor,
  useColors,
  useThemeMode,
  useThemeStore,
} from "@/lib/theme";
import type { QrStyle, ShareTemplate } from "$/lib/utils/share";
import { upiLink } from "$/lib/utils/upi";
import { QrCard } from "./qr-card";
import { sendShare } from "./send";
import { QR_STYLE_OPTIONS, TEMPLATE_OPTIONS } from "./share-options";

/**
 * `/share-card?link=<url>&upi=<id>&message=<text>`: a book or person link
 * sent with a picture: a QR of the link to open the page and, with a UPI
 * ID, the UPI QR to pay. The look starts from Settings → Sharing.
 */
export function LinkShare(props: {
  url: string;
  /** The link's or the profile's; null leaves the pay QR off. */
  upiId: string | null;
  /** The link's "Name on UPI"; else the profile name. */
  payeeName: string | null;
  message: string | null;
  /** What they still owe (paise), shown big on the picture. */
  due: number | null;
}) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const saved = useSharePrefs();
  const me = useMe().data;
  const [template, setTemplate] = useState<ShareTemplate | null>(null);
  const look = template ?? saved.prefs.TEMPLATE;
  const [qrStyle, setQrStyle] = useState<QrStyle | null>(null);
  const qr = qrStyle ?? saved.prefs.QR;
  const appMode = useThemeMode();
  const admin = useThemeStore((s) => s.admin);
  const user = useThemeStore((s) => s.user);
  const palette = paletteFor(look === "theme" ? appMode : look, admin, user);

  const id = props.upiId?.trim();
  const payeeName = props.payeeName?.trim() || me?.name?.trim() || id || "";
  const upi = id ? { id, payeeName, link: upiLink({ id, payeeName }) } : null;
  const text = props.message ? `${props.message}\n${props.url}` : props.url;

  const card = useRef<CardRef>(null);
  const [busy, setBusy] = useState(false);
  const win = useWindowDimensions();
  const stageH = Math.min(CARD_H + 16, Math.round(win.height * 0.5));
  const scale = Math.max(0.4, Math.min(1, (stageH - 16) / CARD_H));

  const share = async () => {
    if (busy || !card.current) return;
    setBusy(true);
    try {
      const picture = await snapshot(card);
      haptic("tap");
      if (await sendShare(picture, text)) router.back();
    } catch (e) {
      Alert.alert("Couldn't share", (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <View
      style={[
        styles.root,
        { backgroundColor: c.background, paddingBottom: insets.bottom + 16 },
      ]}
    >
      <View style={styles.head}>
        <SheetHeader title="Share link" />
      </View>
      <View style={[styles.stage, { height: stageH }]}>
        <View
          style={[
            styles.clip,
            {
              transform: [{ scale }],
              marginVertical: (-(1 - scale) * CARD_H) / 2,
              marginHorizontal: (-(1 - scale) * CARD_W) / 2,
            },
          ]}
        >
          <QrCard
            ref={card}
            url={props.url}
            title={props.message}
            upi={upi}
            due={props.due}
            c={palette}
            qr={qr}
          />
        </View>
      </View>
      <View style={styles.options}>
        <Text style={{ color: c.muted, fontSize: 13 }} numberOfLines={2}>
          {text}
        </Text>
        <Segmented
          style={styles.segment}
          value={look}
          options={TEMPLATE_OPTIONS}
          onChange={setTemplate}
        />
        <Segmented
          style={styles.segment}
          value={qr}
          options={QR_STYLE_OPTIONS}
          onChange={setQrStyle}
        />
      </View>
      <Pressable
        onPress={share}
        disabled={busy}
        style={({ pressed }) => [
          styles.button,
          {
            backgroundColor: c.primary,
            opacity: busy ? 0.5 : pressed ? 0.8 : 1,
          },
        ]}
      >
        {busy ? (
          <ActivityIndicator color={c.onPrimary} />
        ) : (
          <Text style={[styles.buttonText, { color: c.onPrimary }]}>
            Share link & QR code
          </Text>
        )}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: IOS ? { flex: 1 } : {},
  head: { paddingHorizontal: 20, paddingTop: 22 },
  stage: { alignItems: "center", justifyContent: "center", paddingVertical: 8 },
  clip: { width: CARD_W, height: CARD_H, borderRadius: 28, overflow: "hidden" },
  options: { gap: 10, paddingHorizontal: 20 },
  segment: { width: "100%", height: 34 },
  button: {
    marginHorizontal: 20,
    marginTop: 14,
    height: 52,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonText: { fontSize: 17, fontWeight: "700" },
});
