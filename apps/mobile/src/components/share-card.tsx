import { onColor } from "$/lib/utils/color-math";
import type { QrStyle } from "$/lib/utils/share";
import { Image } from "expo-image";
import type { ComponentRef, Ref } from "react";
import { StyleSheet, Text, View } from "react-native";

import { gradient } from "@/lib/gradient";
import type { Palette } from "@/lib/theme";

import { BalancePanel, type CardData, TxnPanel } from "./share-card-panels";
import { styles } from "./share-card-panels.styles";
import { Qr } from "./share/qr";

const ICON = require("@/assets/icons/classic-thumb.png");

const OWL = require("@/assets/images/splash-icon.png");

const QR = 96;

export type CardRef = ComponentRef<typeof View>;

export function ShareCard({
  data,
  c,
  qr,
  ref,
}: {
  data: CardData;
  c: Palette;
  qr?: QrStyle;
  ref?: Ref<CardRef>;
}) {
  const onHero = onColor(c.hero);
  return (
    <View ref={ref} collapsable={false} style={styles.frame}>
      <View style={[StyleSheet.absoluteFill, gradient([c.hero, c.heroEnd])]} />
      <Image source={OWL} style={styles.watermark} contentFit="contain" />

      <View style={styles.header}>
        <Image source={ICON} style={styles.logo} />
        <Text style={[styles.brand, { color: onHero }]}>SpentOwl</Text>
      </View>

      <View style={[styles.panel, { backgroundColor: c.card }]}>
        {data.kind === "txn" ? (
          <TxnPanel data={data} c={c} />
        ) : (
          <BalancePanel data={data} c={c} />
        )}
      </View>

      {data.upi ? (
        <View style={styles.footer}>
          <View style={styles.qrTile}>
            <Qr value={data.upi.link} size={QR} style={qr} />
          </View>
          <View style={styles.qrText}>
            <Text style={[styles.scanLabel, { color: onHero }]}>
              SCAN TO PAY
            </Text>
            <Text style={[styles.payee, { color: onHero }]} numberOfLines={1}>
              {data.upi.payeeName}
            </Text>
            <Text
              style={[styles.upiId, { color: onHero }]}
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              {data.upi.id}
            </Text>
            <View
              style={[
                styles.pill,
                styles.pillSmall,
                { backgroundColor: c.card },
              ]}
            >
              <Text style={[styles.pillTextSmall, { color: c.primary }]}>
                spentowl.com
              </Text>
            </View>
          </View>
        </View>
      ) : (
        <View style={styles.footer}>
          <Text style={[styles.tagline, { color: onHero }]}>
            Every rupee, accounted for.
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
