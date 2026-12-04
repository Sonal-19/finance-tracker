import { router, useLocalSearchParams } from "expo-router";
import { useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  Share,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { captureRef } from "react-native-view-shot";
import {
  CARD_H,
  CARD_W,
  type CardData,
  type CardRef,
  ShareCard,
} from "@/components/share-card";
import { haptic } from "@/lib/haptics";
import { useMe, useTransaction } from "@/lib/queries";
import { usePeople } from "@/lib/split";
import {
  paletteFor,
  useColors,
  useThemeMode,
  useThemeStore,
} from "@/lib/theme";
import { THEME_MODES, type ThemeMode } from "$/lib/utils/theme";

const MODE_LABEL: Record<ThemeMode, string> = {
  light: "Light",
  dark: "Dark",
  amoled: "AMOLED",
};

/**
 * `/share-card?txn=<id>` or `?person=<id>`: a picture of a transaction or a
 * balance in the user's theme, previewed here and shared as a JPEG (the card
 * itself carries the logo and spentowl.com). The picture is the visible
 * preview, captured at the screen's scale (1080×1350 on a @3x iPhone).
 */
export default function ShareCardScreen() {
  const params = useLocalSearchParams<{ txn?: string; person?: string }>();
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
    <Preview
      data={
        t
          ? {
              kind: "txn",
              title: t.note || t.category.name,
              amount: t.amount,
              type: t.type,
              category: t.category.name,
              icon: t.category.icon,
              color: t.category.color,
              date: t.date,
              split: !!t.splitId,
            }
          : null
      }
    />
  );
}

function PersonShare({ id }: { id: number }) {
  // The list's balance counts payments still waiting to sync.
  const p = usePeople().data?.find((x) => x.id === id);
  const me = useMe().data;
  return (
    <Preview
      data={
        p
          ? {
              kind: "balance",
              name: p.name,
              me: me?.name ?? null,
              net: p.balance.net,
            }
          : null
      }
    />
  );
}

function Preview({ data }: { data: CardData | null }) {
  const c = useColors();
  const [mode, setMode] = useState<ThemeMode>(useThemeMode());
  const admin = useThemeStore((s) => s.admin);
  const user = useThemeStore((s) => s.user);
  const palette = paletteFor(mode, admin, user);
  const card = useRef<CardRef>(null);
  const [busy, setBusy] = useState(false);

  const share = async () => {
    if (!card.current || busy) return;
    setBusy(true);
    try {
      const uri = await captureRef(card, {
        // ~200 KB instead of a 1 MB PNG; the card has no transparency.
        format: "jpg",
        quality: 0.92,
        result: "tmpfile",
      });
      haptic("tap");
      // The file alone: adding a message makes iOS share it as a plain
      // file (no thumbnail, no Save Image).
      const res = await Share.share({ url: uri });
      if (res.action === Share.sharedAction) router.back();
    } catch (e) {
      Alert.alert("Couldn't make the picture", (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={[styles.root, { backgroundColor: c.background }]}>
      <View style={styles.header}>
        <Pressable hitSlop={12} onPress={() => router.back()}>
          <Text style={[styles.headerBtn, { color: c.primary }]}>Cancel</Text>
        </Pressable>
        <Text style={[styles.headerTitle, { color: c.foreground }]}>Share</Text>
        <View style={{ width: 52 }} />
      </View>

      <View style={styles.stage}>
        {data ? (
          // Rounded here only: the PNG itself keeps square corners, which
          // every chat app shows cleanly.
          <View style={styles.clip}>
            <ShareCard ref={card} data={data} c={palette} />
          </View>
        ) : (
          <View style={styles.placeholder}>
            <ActivityIndicator />
          </View>
        )}
      </View>

      <View style={[styles.segment, { backgroundColor: c.surface }]}>
        {THEME_MODES.map((m) => (
          <Pressable
            key={m}
            onPress={() => {
              haptic("select");
              setMode(m);
            }}
            style={[
              styles.segmentItem,
              m === mode && { backgroundColor: c.card },
            ]}
          >
            <Text
              style={{
                color: m === mode ? c.foreground : c.muted,
                fontWeight: m === mode ? "700" : "500",
              }}
            >
              {MODE_LABEL[m]}
            </Text>
          </Pressable>
        ))}
      </View>

      <Pressable
        onPress={share}
        disabled={!data || busy}
        style={({ pressed }) => [
          styles.button,
          {
            backgroundColor: c.primary,
            opacity: !data || busy ? 0.5 : pressed ? 0.8 : 1,
          },
        ]}
      >
        {busy ? (
          <ActivityIndicator color={c.onPrimary} />
        ) : (
          <Text style={[styles.buttonText, { color: c.onPrimary }]}>
            Share picture
          </Text>
        )}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingBottom: 32 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 8,
  },
  headerBtn: { fontSize: 17 },
  headerTitle: { fontSize: 17, fontWeight: "600" },
  stage: { flex: 1, alignItems: "center", justifyContent: "center" },
  clip: { borderRadius: 28, overflow: "hidden" },
  placeholder: {
    width: CARD_W,
    height: CARD_H,
    alignItems: "center",
    justifyContent: "center",
  },
  segment: {
    flexDirection: "row",
    marginHorizontal: 20,
    borderRadius: 12,
    padding: 3,
  },
  segmentItem: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 8,
    borderRadius: 9,
  },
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
