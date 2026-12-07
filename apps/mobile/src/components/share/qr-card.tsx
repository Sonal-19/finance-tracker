import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import type { Ref } from "react";
import { StyleSheet, Text, View } from "react-native";
import { CARD_H, CARD_W, type CardRef } from "@/components/share-card";
import type { Palette } from "@/lib/theme";
import type { ShareUpi } from "$/lib/utils/share";
import { onColor, QR_COLORS } from "$/lib/utils/theme";
import { Qr } from "./qr";

const ICON = require("@/assets/icons/classic.png");

/**
 * A share link as a picture: a QR of the link to scan and open the page,
 * and (with a UPI ID) the sharer's UPI QR to pay. Same frame as `ShareCard`.
 */
export function QrCard({
  url,
  title,
  upi,
  c,
  ref,
}: {
  url: string;
  title: string | null;
  upi: ShareUpi | null;
  c: Palette;
  ref?: Ref<CardRef>;
}) {
  const onHero = onColor(c.hero);
  const big = upi ? 168 : 196;
  return (
    <View ref={ref} collapsable={false} style={styles.frame}>
      <LinearGradient
        colors={[c.hero, c.heroEnd]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <View style={styles.header}>
        <Image source={ICON} style={styles.logo} />
        <Text style={[styles.brand, { color: onHero }]}>SpentOwl</Text>
      </View>
      <View style={[styles.panel, { backgroundColor: c.card }]}>
        <Text style={[styles.label, { color: c.muted }]}>SCAN TO OPEN</Text>
        <View style={styles.qrTile}>
          <Qr value={url} size={big} />
        </View>
        <Text style={[styles.title, { color: c.foreground }]} numberOfLines={1}>
          {title || "Our shared bills"}
        </Text>
      </View>
      {upi ? (
        <View style={styles.footer}>
          <View style={[styles.qrTile, styles.qrSmall]}>
            <Qr value={upi.link} size={64} />
          </View>
          <View style={styles.payText}>
            <Text style={[styles.payLabel, { color: onHero }]}>
              SCAN TO PAY
            </Text>
            <Text style={[styles.payee, { color: onHero }]} numberOfLines={1}>
              {upi.payeeName}
            </Text>
            <Text
              style={[styles.payId, { color: onHero }]}
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              {upi.id}
            </Text>
          </View>
        </View>
      ) : (
        <View style={styles.footer}>
          <Text style={[styles.tagline, { color: onHero }]}>
            No account needed to open it.
          </Text>
          <View style={[styles.pill, { backgroundColor: c.card }]}>
            <Text style={[styles.pillText, { color: c.primary }]}>
              spentowl.com
            </Text>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    width: CARD_W,
    height: CARD_H,
    overflow: "hidden",
    padding: 24,
    justifyContent: "space-between",
  },
  header: { flexDirection: "row", alignItems: "center", gap: 10 },
  logo: { width: 34, height: 34, borderRadius: 9 },
  brand: { fontSize: 20, fontWeight: "800", letterSpacing: -0.3 },
  panel: { borderRadius: 24, padding: 16, alignItems: "center" },
  label: { fontSize: 11, fontWeight: "700", letterSpacing: 1.2 },
  qrTile: {
    marginTop: 10,
    padding: 10,
    borderRadius: 16,
    backgroundColor: QR_COLORS.bg,
  },
  qrSmall: { marginTop: 0, padding: 6, borderRadius: 12 },
  title: { fontSize: 17, fontWeight: "800", marginTop: 10 },
  footer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  payText: { flex: 1, marginLeft: 14, gap: 1 },
  payLabel: {
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 1.2,
    opacity: 0.85,
  },
  payee: { fontSize: 16, fontWeight: "800" },
  payId: { fontSize: 13, fontWeight: "600", opacity: 0.9 },
  tagline: { fontSize: 13, fontWeight: "600", opacity: 0.9 },
  pill: { borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  pillText: { fontSize: 14, fontWeight: "800" },
});
