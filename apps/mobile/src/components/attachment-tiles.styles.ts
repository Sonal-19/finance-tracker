import { StyleSheet } from "react-native";

export const W = 104;

const H = 136;

export const GAP = 10;

export const styles = StyleSheet.create({
  card: { borderRadius: 16, overflow: "hidden", borderCurve: "continuous" },
  strip: { gap: GAP, padding: 12 },
  tile: {
    width: W,
    height: H,
    borderRadius: 12,
    borderCurve: "continuous",
    overflow: "hidden",
  },
  fill: { width: "100%", height: "100%" },
  center: { alignItems: "center", justifyContent: "center" },
  rule: { height: StyleSheet.hairlineWidth, marginLeft: 46 },
  pdf: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    padding: 8,
  },
  pdfName: { fontSize: 11, textAlign: "center" },
  badge: {
    position: "absolute",
    bottom: 6,
    right: 6,
    backgroundColor: "rgba(0,0,0,0.55)",
    borderRadius: 10,
    padding: 3,
  },
  more: { position: "absolute", top: 2, right: 2 },
});
