import { router, useLocalSearchParams } from "expo-router";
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
import { captureRef } from "react-native-view-shot";
import { LinkShare } from "@/components/share/link-share";
import { sendShare } from "@/components/share/send";
import { ShareOptions } from "@/components/share/share-options";
import {
  CARD_H,
  CARD_W,
  type CardData,
  type CardRef,
  ShareCard,
} from "@/components/share-card";
import { SheetHeader } from "@/components/ui";
import { formatAmount, formatDay } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { IOS } from "@/lib/platform";
import { useMe, useTransaction } from "@/lib/queries";
import { useSharePrefs } from "@/lib/share-prefs";
import { usePeople } from "@/lib/split";
import {
  paletteFor,
  useColors,
  useThemeMode,
  useThemeStore,
} from "@/lib/theme";
import {
  SHARE_FIELDS,
  type ShareField,
  type SharePrefs,
  type ShareSubject,
  type ShareUpi,
  sendsPhoto,
  sendsText,
  shareText,
  shareUpi,
  visibleTxn,
} from "$/lib/utils/share";

/**
 * `/share-card?txn=<id>` or `?person=<id>`: share a transaction or a balance
 * as a picture (1080×1350 JPEG of the preview, in a chosen look), a text
 * message, or both, starting from the user's saved choices
 * (`USER_CONFIG.SHARE`, Settings → Sharing) so it's usually one tap.
 * `?link=&upi=` sends a share link with its QR and the UPI QR (`LinkShare`).
 */
export default function ShareCardScreen() {
  const params = useLocalSearchParams<{
    txn?: string;
    person?: string;
    link?: string;
    upi?: string;
    payee?: string;
    message?: string;
  }>();
  if (params.link)
    return (
      <LinkShare
        url={params.link}
        upiId={params.upi || null}
        payeeName={params.payee || null}
        message={params.message || null}
      />
    );
  return params.person ? (
    <PersonShare id={Number(params.person)} />
  ) : (
    <TxnShare id={Number(params.txn ?? 0)} />
  );
}

/** Offline-created transactions have negative ids until they sync. */
function TxnShare({ id }: { id: number }) {
  const t = useTransaction(id).data;
  return (
    <Composer
      fields={SHARE_FIELDS}
      subject={
        t
          ? {
              kind: "txn",
              note: t.note,
              category: t.category.name,
              amount: t.amount,
              type: t.type,
              date: t.date,
              split: !!t.splitId,
            }
          : null
      }
      look={t ? { icon: t.category.icon, color: t.category.color } : null}
    />
  );
}

function PersonShare({ id }: { id: number }) {
  // The list's balance counts payments still waiting to sync.
  const p = usePeople().data?.find((x) => x.id === id);
  const me = useMe().data;
  return (
    <Composer
      fields={["AMOUNT", "UPI"]}
      subject={
        p
          ? {
              kind: "balance",
              name: p.name,
              me: me?.name ?? null,
              net: p.balance.net,
            }
          : null
      }
      look={null}
    />
  );
}

/** The card's data after the sharer's choices. */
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

function Composer(props: {
  subject: ShareSubject | null;
  look: { icon?: string | null; color?: string | null } | null;
  fields: readonly ShareField[];
}) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const saved = useSharePrefs();
  // This share's choices: the saved ones until changed here.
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
  // The card is 360×450 (captured at that size). The preview gets a fixed
  // share of the window, not flex: the Android sheet sizes itself to its
  // content, so a flexible preview grew it off the screen.
  const win = useWindowDimensions();
  const photo = sendsPhoto(prefs.FORMAT);
  // The sharer's UPI QR: only offered when there is one to show here
  // (a UPI ID saved, and not a balance the sharer owes).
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
  // Room for the caption under the picture when sending both.
  const caption = text ? 64 : 0;
  const stageH = Math.min(CARD_H + 16 + caption, Math.round(win.height * 0.5));
  const scale = Math.max(0.4, Math.min(1, (stageH - 16 - caption) / CARD_H));

  // A choice saved elsewhere (another device) shows up here unless changed.
  const [readyWas, setReadyWas] = useState(saved.ready);
  if (readyWas !== saved.ready) {
    setReadyWas(saved.ready);
    setLocal({});
  }

  const share = async () => {
    if (!props.subject || busy) return;
    setBusy(true);
    try {
      const picture =
        photo && card.current
          ? await captureRef(card, {
              // ~200 KB instead of a 1 MB PNG; the card has no transparency.
              format: "jpg",
              quality: 0.92,
              result: "tmpfile",
            })
          : null;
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
          // Rounded here only: the picture keeps square corners, which
          // every chat app shows cleanly.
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

      <Pressable
        onPress={share}
        disabled={!props.subject || busy}
        style={({ pressed }) => [
          styles.button,
          {
            backgroundColor: c.primary,
            opacity: !props.subject || busy ? 0.5 : pressed ? 0.8 : 1,
          },
        ]}
      >
        {busy ? (
          <ActivityIndicator color={c.onPrimary} />
        ) : (
          <Text style={[styles.buttonText, { color: c.onPrimary }]}>
            {label}
          </Text>
        )}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  // iOS sheets are full height: fill them. Android's fit their content.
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
