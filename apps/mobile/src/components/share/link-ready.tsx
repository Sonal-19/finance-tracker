import { StyleSheet, Text, View } from "react-native";

import { NativeButton } from "@/components/native/button";
import { SymbolView } from "@/components/symbol";
import { copyLink, openLinkQr, shareLink } from "@/lib/links";
import { useMe } from "@/lib/queries";
import { useColors } from "@/lib/theme";

type Link = {
  url: string;
  message: string | null;
  upiId: string | null;
  payeeName?: string | null;
};

/**
 * Sending a public link: the address, Share, and QR code / Copy. Shown in
 * the link sheets (`person/link`, `books/link`) as soon as a link is made,
 * and on top when editing one. `made`: it was made just now.
 */
export function LinkReady({ link, made }: { link: Link; made?: boolean }) {
  const c = useColors();
  const profileUpi = useMe().data?.upiId?.trim() || null;
  return (
    <View style={[styles.card, { backgroundColor: c.card }]}>
      {made ? (
        <View style={styles.done}>
          <SymbolView
            name="checkmark.circle.fill"
            size={44}
            tintColor={c.income}
          />
          <Text style={[styles.title, { color: c.foreground }]}>
            Your link is ready
          </Text>
          <Text style={[styles.sub, { color: c.muted }]}>
            Copied too, so you can paste it anywhere.
          </Text>
        </View>
      ) : null}
      <View style={[styles.url, { backgroundColor: c.background }]}>
        <SymbolView name="link" size={15} tintColor={c.muted} />
        <Text
          style={[styles.urlText, { color: c.foreground }]}
          numberOfLines={1}
          ellipsizeMode="middle"
          selectable
        >
          {link.url.replace(/^https?:\/\//, "")}
        </Text>
      </View>
      <NativeButton
        wide
        symbol="square.and.arrow.up"
        label="Share link"
        onPress={() => void shareLink(link.url, link.message)}
      />
      <View style={styles.row}>
        <NativeButton
          wide
          variant="glass"
          size="regular"
          color={c.foreground}
          label="QR code"
          style={styles.half}
          onPress={() => openLinkQr(link, profileUpi)}
        />
        <NativeButton
          wide
          variant="glass"
          size="regular"
          color={c.foreground}
          label="Copy"
          style={styles.half}
          onPress={() => copyLink(link.url)}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 20, padding: 16, gap: 12 },
  done: { alignItems: "center", gap: 6, paddingVertical: 8 },
  title: { fontSize: 20, fontWeight: "700" },
  sub: { fontSize: 14, textAlign: "center" },
  url: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  urlText: { flex: 1, fontSize: 15 },
  row: { flexDirection: "row", gap: 10 },
  half: { flex: 1 },
});
