import { QR_COLORS } from "$/lib/utils/theme-tokens";
import { StyleSheet } from "react-native";

export const CARD_W = 360;

export const CARD_H = 450;

export const styles = StyleSheet.create({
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
    padding: 5,
    borderRadius: 12,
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
