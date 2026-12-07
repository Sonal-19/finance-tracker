import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import type { ComponentRef, Ref } from "react";
import { StyleSheet, Text, View } from "react-native";
import { SymbolView } from "@/components/symbol";
import { formatAmount, formatDay } from "@/lib/format";
import { symbolFor } from "@/lib/icons";
import type { Palette } from "@/lib/theme";
import type { ShareUpi } from "$/lib/utils/share";
import { onColor, QR_COLORS } from "$/lib/utils/theme";
import { Qr } from "./share/qr";

const ICON = require("@/assets/icons/classic.png");
const OWL = require("@/assets/images/splash-icon.png");

/** What a share card shows. Only what the sharer chose to send: no payment
 * method, book or account names. `upi` (from `shareUpi`) puts the sharer's
 * UPI QR and ID in the footer. */
export type CardData = { upi?: ShareUpi | null } & (
  | {
      kind: "txn";
      /** The note, else the category (`visibleTxn` in `$/lib/utils/share`). */
      title: string;
      /** The category under the note; null when hidden or the title. */
      sub: string | null;
      /** null = hidden by the sharer. */
      amount: number | null;
      type: "credit" | "debit";
      /** null when the category is hidden (a plain icon instead). */
      icon?: string | null;
      color?: string | null;
      date: string | null;
      /** The sharer's share of a split bill. */
      split: boolean;
    }
  | {
      kind: "balance";
      /** The other person. */
      name: string;
      /** The sharer's own name (null for a guest). */
      me: string | null;
      /** + they owe the sharer, − the sharer owes them (paise). */
      net: number;
      /** false = the figure is left off. */
      showAmount: boolean;
    }
);

/** 4:5, so it fills a WhatsApp / Instagram post; 1080×1350 at @3x. */
export const CARD_W = 360;
export const CARD_H = 450;

/** The QR's side on the card (×3 when captured: ~250 px, easy to scan). */
const QR = 84;

const first = (name: string) => name.trim().split(/\s+/)[0] ?? name;

/**
 * A shareable picture in the user's theme: the hero gradient with the owl,
 * a summary panel in the chosen palette, and spentowl.com at the foot.
 * `ref` is what `captureRef` snapshots, so keep it one plain view.
 */
export type CardRef = ComponentRef<typeof View>;

export function ShareCard({
  data,
  c,
  ref,
}: {
  data: CardData;
  c: Palette;
  ref?: Ref<CardRef>;
}) {
  const onHero = onColor(c.hero);
  return (
    <View ref={ref} collapsable={false} style={styles.frame}>
      <LinearGradient
        colors={[c.hero, c.heroEnd]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      {/* The owl, large and faint, as a watermark behind the panel. */}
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
            <Qr value={data.upi.link} size={QR} />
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

function TxnPanel({
  data,
  c,
}: {
  data: Extract<CardData, { kind: "txn" }>;
  c: Palette;
}) {
  const credit = data.type === "credit";
  const chip = data.color ?? c.primary;
  return (
    <>
      <View style={styles.topRow}>
        <View style={[styles.chip, { backgroundColor: chip }]}>
          <SymbolView
            name={data.icon ? symbolFor(data.icon) : "banknote.fill"}
            size={22}
            tintColor={onColor(chip)}
          />
        </View>
        {data.date ? (
          <View style={[styles.tag, { backgroundColor: c.surface }]}>
            <Text style={[styles.tagText, { color: c.muted }]}>
              {formatDay(data.date)}
            </Text>
          </View>
        ) : null}
      </View>
      <Text style={[styles.label, { color: c.muted }]}>
        {data.split
          ? "MY SHARE OF A SPLIT BILL"
          : credit
            ? "RECEIVED"
            : "SPENT"}
      </Text>
      {data.amount !== null ? (
        <Text
          style={[styles.amount, { color: credit ? c.income : c.expense }]}
          numberOfLines={1}
          adjustsFontSizeToFit
        >
          {credit ? "+" : "−"}
          {formatAmount(Math.abs(data.amount))}
        </Text>
      ) : null}
      <Text
        style={[
          styles.title,
          { color: c.foreground },
          data.amount === null && styles.titleBig,
        ]}
        numberOfLines={2}
      >
        {data.title}
      </Text>
      {data.sub ? (
        <Text style={[styles.sub, { color: c.muted }]} numberOfLines={1}>
          {data.sub}
        </Text>
      ) : null}
    </>
  );
}

function BalancePanel({
  data,
  c,
}: {
  data: Extract<CardData, { kind: "balance" }>;
  c: Palette;
}) {
  const settled = Math.abs(data.net) < 1;
  const me = data.me ? first(data.me) : "me";
  const them = first(data.name);
  // Worded for whoever receives it, which is usually the other person.
  const line = settled
    ? `${them} and ${me} are all square`
    : data.net > 0
      ? `${them} owes ${me}`
      : `${me} owes ${them}`;
  return (
    <>
      <View style={styles.topRow}>
        <View style={styles.faces}>
          <Face name={data.me ?? "Me"} c={c} />
          <View style={{ marginLeft: -10 }}>
            <Face name={data.name} c={c} />
          </View>
        </View>
        <View style={[styles.tag, { backgroundColor: c.surface }]}>
          <Text style={[styles.tagText, { color: c.muted }]}>
            SPLIT & SHARE
          </Text>
        </View>
      </View>
      <Text style={[styles.label, { color: c.muted }]}>
        {settled ? "BALANCE" : "OUTSTANDING"}
      </Text>
      <Text
        style={[styles.amount, { color: settled ? c.income : c.foreground }]}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {settled
          ? "Settled up"
          : data.showAmount
            ? formatAmount(Math.abs(data.net))
            : data.net > 0
              ? "Owed to me"
              : "I owe"}
      </Text>
      <Text style={[styles.title, { color: c.foreground }]} numberOfLines={2}>
        {line}
      </Text>
      {settled ? null : (
        <Text style={[styles.sub, { color: c.muted }]}>
          Settle up by UPI whenever convenient.
        </Text>
      )}
    </>
  );
}

function Face({ name, c }: { name: string; c: Palette }) {
  return (
    <View
      style={[styles.face, { backgroundColor: c.primary, borderColor: c.card }]}
    >
      <Text style={[styles.faceText, { color: c.onPrimary }]}>
        {name.trim().slice(0, 1).toUpperCase()}
      </Text>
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
  watermark: {
    position: "absolute",
    width: 260,
    height: 278,
    right: -70,
    top: -40,
    opacity: 0.14,
  },
  header: { flexDirection: "row", alignItems: "center", gap: 10 },
  logo: { width: 34, height: 34, borderRadius: 9 },
  brand: { fontSize: 20, fontWeight: "800", letterSpacing: -0.3 },
  panel: {
    borderRadius: 24,
    padding: 22,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 18,
  },
  chip: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  tag: { borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  tagText: { fontSize: 12, fontWeight: "700", letterSpacing: 0.4 },
  label: { fontSize: 11, fontWeight: "700", letterSpacing: 1.2 },
  amount: {
    fontSize: 40,
    fontWeight: "800",
    letterSpacing: -1,
    fontVariant: ["tabular-nums"],
    marginTop: 4,
  },
  title: { fontSize: 18, fontWeight: "700", marginTop: 6 },
  titleBig: { fontSize: 30, marginTop: 10 },
  sub: { fontSize: 14, marginTop: 4 },
  faces: { flexDirection: "row" },
  face: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 3,
    alignItems: "center",
    justifyContent: "center",
  },
  faceText: { fontSize: 18, fontWeight: "800" },
  footer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  tagline: { fontSize: 13, fontWeight: "600", opacity: 0.9 },
  pill: { borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  pillText: { fontSize: 14, fontWeight: "800" },
  qrTile: {
    padding: 7,
    borderRadius: 14,
    backgroundColor: QR_COLORS.bg,
  },
  qrText: { flex: 1, marginLeft: 14, gap: 2, alignItems: "flex-start" },
  scanLabel: {
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 1.2,
    opacity: 0.85,
  },
  payee: { fontSize: 17, fontWeight: "800" },
  upiId: { fontSize: 13, fontWeight: "600", opacity: 0.9, marginBottom: 6 },
  pillSmall: { paddingHorizontal: 10, paddingVertical: 5 },
  pillTextSmall: { fontSize: 12, fontWeight: "800" },
});
