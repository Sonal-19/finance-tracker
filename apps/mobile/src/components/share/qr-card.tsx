import { onColor } from "$/lib/utils/color-math";
import type { QrStyle, ShareUpi } from "$/lib/utils/share";
import { QR_COLORS } from "$/lib/utils/theme-tokens";
import { Image } from "expo-image";
import type { Ref } from "react";
import { StyleSheet, Text, View } from "react-native";

import { type CardRef } from "@/components/share-card";
import { CARD_H, CARD_W } from "@/components/share-card-panels.styles";
import { formatAmount } from "@/lib/format";
import { gradient } from "@/lib/gradient";
import type { Palette } from "@/lib/theme";

import { Qr } from "./qr";

const ICON = require("@/assets/icons/classic-thumb.png");
const OWL = require("@/assets/images/splash-icon.png");

const QR = 188;
const QR_WITH_AMOUNT = 148;

// One QR only, so a camera never picks the wrong code.
export function QrCard({
  url,
  title,
  upi,
  due,
  c,
  qr,
  ref,
}: {
  url: string;
  title: string | null;
  upi: ShareUpi | null;
  due?: number | null;
  c: Palette;
  qr?: QrStyle;
  ref?: Ref<CardRef>;
}) {
  const onHero = onColor(c.hero);
  const owed = due && due > 0 ? due : null;
  return (
    <View ref={ref} collapsable={false} style={styles.frame}>
      <View style={[StyleSheet.absoluteFill, gradient([c.hero, c.heroEnd])]} />
      <Image source={OWL} style={styles.watermark} contentFit="contain" />

      <View style={styles.header}>
        <Image source={ICON} style={styles.logo} />
        <Text style={[styles.brand, { color: onHero }]}>SpentOwl</Text>
      </View>

      <View>
        <Text
          style={[styles.title, { color: onHero }]}
          numberOfLines={1}
          adjustsFontSizeToFit
        >
          {title || "Our shared bills"}
        </Text>
        <Text style={[styles.sub, { color: onHero }]} numberOfLines={1}>
          Scan to see the bills and settle up
        </Text>
        {owed ? (
          <>
            <Text style={[styles.dueLabel, { color: onHero }]}>AMOUNT DUE</Text>
            <Text
              style={[styles.due, { color: onHero }]}
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              {formatAmount(owed)}
            </Text>
          </>
        ) : null}
      </View>

      <View style={[styles.panel, { backgroundColor: c.card }]}>
        <View style={styles.qrTile}>
          <Qr value={url} size={owed ? QR_WITH_AMOUNT : QR} style={qr} />
        </View>
        <Text style={[styles.hint, { color: c.muted }]}>
          Point your phone camera here
        </Text>
      </View>

      <View style={styles.footer}>
        {upi ? (
          <View style={styles.payText}>
            <Text style={[styles.payLabel, { color: onHero }]}>
              PAY {upi.payeeName.toUpperCase()} BY UPI
            </Text>
            <Text
              style={[styles.payId, { color: onHero }]}
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              {upi.id}
            </Text>
          </View>
        ) : (
          <Text style={[styles.payText, styles.tagline, { color: onHero }]}>
            No account needed to open it.
          </Text>
        )}
        <View style={[styles.pill, { backgroundColor: c.card }]}>
          <Text style={[styles.pillText, { color: c.primary }]}>
            spentowl.com
          </Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    width: CARD_W,
    height: CARD_H,
    overflow: "hidden",
    padding: 22,
    justifyContent: "space-between",
  },
  watermark: {
    position: "absolute",
    width: 240,
    height: 256,
    right: -70,
    top: -50,
    opacity: 0.14,
  },
  header: { flexDirection: "row", alignItems: "center", gap: 9 },
  logo: { width: 30, height: 30, borderRadius: 8 },
  brand: { fontSize: 18, fontWeight: "800", letterSpacing: -0.3 },
  title: { fontSize: 26, fontWeight: "800", letterSpacing: -0.5 },
  sub: { fontSize: 13, fontWeight: "600", opacity: 0.85, marginTop: 2 },
  dueLabel: {
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1.1,
    opacity: 0.8,
    marginTop: 12,
  },
  due: {
    fontSize: 34,
    fontWeight: "800",
    letterSpacing: -0.8,
    fontVariant: ["tabular-nums"],
  },
  panel: {
    alignSelf: "center",
    alignItems: "center",
    borderRadius: 26,
    paddingTop: 14,
    paddingHorizontal: 14,
    paddingBottom: 10,
  },
  qrTile: {
    padding: 8,
    borderRadius: 16,
    backgroundColor: QR_COLORS.bg,
  },
  hint: { fontSize: 11, fontWeight: "700", letterSpacing: 0.3, marginTop: 8 },
  footer: { flexDirection: "row", alignItems: "center", gap: 12 },
  payText: { flex: 1, gap: 1 },
  payLabel: {
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1.1,
    opacity: 0.8,
  },
  payId: { fontSize: 15, fontWeight: "700" },
  tagline: { fontSize: 13, fontWeight: "600", opacity: 0.9 },
  pill: { borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 },
  pillText: { fontSize: 13, fontWeight: "800" },
});
