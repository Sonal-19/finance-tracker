import {
  sendsPhoto,
  sendsText,
  type ShareField,
  type SharePrefs,
  type ShareSubject,
  shareText,
  type ShareUpi,
  shareUpi,
  visibleTxn,
} from "$/lib/utils/share";
import { router } from "expo-router";
import { useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { NativeButton } from "@/components/native/button";
import { type CardRef, ShareCard } from "@/components/share-card";
import { type CardData } from "@/components/share-card-panels";
import { CARD_H, CARD_W } from "@/components/share-card-panels.styles";
import { sendShare } from "@/components/share/send";
import { ShareOptions } from "@/components/share/share-options";
import { SheetHeader } from "@/components/sheet-header";
import { formatAmount, formatDay } from "@/lib/format";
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

function cardOf(
  s: ShareSubject,
  prefs: SharePrefs,
  look: { icon?: string | null; color?: string | null } | null,
  upi: ShareUpi | null,
): CardData {
  if (s.kind === "balance")
    return { ...s, showAmount: prefs.AMOUNT === "shown", upi };
  const v = visibleTxn(s, prefs);
  const showCategory = prefs.CATEGORY === "shown";
  return {
    kind: "txn",
    title: v.title,
    sub: v.sub,
    amount: v.amount,
    type: s.type,
    date: v.date,
    split: s.split,
    icon: showCategory ? look?.icon : null,
    color: showCategory ? look?.color : null,
    upi,
  };
}

export function Composer(props: {
  subject: ShareSubject | null;
  look: { icon?: string | null; color?: string | null } | null;
  fields: readonly ShareField[];
}) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const saved = useSharePrefs();
  const [local, setLocal] = useState<Partial<SharePrefs>>({});
  const prefs: SharePrefs = { ...saved.prefs, ...local };
  const changed = (Object.keys(local) as (keyof SharePrefs)[]).some(
    (k) => local[k] !== saved.prefs[k],
  );

  const appMode = useThemeMode();
  const mode = prefs.TEMPLATE === "theme" ? appMode : prefs.TEMPLATE;
  const admin = useThemeStore((s) => s.admin);
  const user = useThemeStore((s) => s.user);
  const palette = paletteFor(mode, admin, user);

  const card = useRef<CardRef>(null);
  const [busy, setBusy] = useState(false);
  const win = useWindowDimensions();
  const photo = sendsPhoto(prefs.FORMAT);
  const me = useMe().data;
  const meUpi = me ? { upiId: me.upiId ?? null, name: me.name } : null;
  const upi = props.subject ? shareUpi(props.subject, prefs, meUpi) : null;
  const canUpi =
    !!props.subject &&
    !!shareUpi(props.subject, { ...prefs, UPI: "shown" }, meUpi);
  const fields = props.fields.filter((f) => f !== "UPI" || canUpi);
  const text =
    props.subject && sendsText(prefs.FORMAT)
      ? shareText(
          props.subject,
          prefs,
          { amount: formatAmount, day: formatDay },
          upi,
        )
      : null;
  const caption = text ? 64 : 0;
  const stageH = Math.min(CARD_H + 16 + caption, Math.round(win.height * 0.5));
  const scale = Math.max(0.4, Math.min(1, (stageH - 16 - caption) / CARD_H));

  const [readyWas, setReadyWas] = useState(saved.ready);
  if (readyWas !== saved.ready) {
    setReadyWas(saved.ready);
    setLocal({});
  }

  const share = async () => {
    if (!props.subject || busy) return;
    setBusy(true);
    try {
      const picture = photo && card.current ? await snapshot(card) : null;
      haptic("tap");
      if (await sendShare(picture, text)) router.back();
    } catch (e) {
      Alert.alert("Couldn't share", (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const label =
    prefs.FORMAT === "both"
      ? "Share picture & text"
      : photo
        ? "Share picture"
        : "Share text";

  return (
    <View
      style={[
        styles.root,
        { backgroundColor: c.background, paddingBottom: insets.bottom + 16 },
      ]}
    >
      <View style={styles.head}>
        <SheetHeader title="Share" />
      </View>

      <View style={[styles.stage, photo ? { height: stageH } : null]}>
        {!props.subject ? (
          <ActivityIndicator />
        ) : photo ? (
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
            <ShareCard
              ref={card}
              data={cardOf(props.subject, prefs, props.look, upi)}
              c={palette}
              qr={prefs.QR}
            />
          </View>
        ) : null}
        {text ? (
          <View
            style={[
              styles.textBubble,
              { backgroundColor: c.card, borderColor: c.border },
              photo && styles.textUnder,
            ]}
          >
            <Text
              style={{ color: c.foreground, fontSize: 14, lineHeight: 20 }}
              numberOfLines={photo ? 2 : undefined}
            >
              {text}
            </Text>
          </View>
        ) : null}
      </View>

      <ShareOptions
        value={prefs}
        fields={fields}
        hasQr={!!upi}
        onChange={(patch) => setLocal((l) => ({ ...l, ...patch }))}
        onMakeDefault={
          changed
            ? () => {
                saved.set(local);
                setLocal({});
              }
            : undefined
        }
      />

      <NativeButton
        wide
        label={label}
        busy={busy}
        disabled={!props.subject}
        onPress={share}
        style={styles.button}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: IOS ? { flex: 1 } : {},
  head: { paddingHorizontal: 20, paddingTop: 22 },
  stage: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 8,
  },
  clip: {
    width: CARD_W,
    height: CARD_H,
    borderRadius: 28,
    overflow: "hidden",
  },
  textBubble: {
    marginHorizontal: 20,
    padding: 14,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    maxWidth: CARD_W,
    alignSelf: "stretch",
  },
  textUnder: { marginTop: 10, paddingVertical: 8 },
  button: { marginHorizontal: 20, marginTop: 14 },
});
