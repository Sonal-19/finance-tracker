import { StyleSheet } from "react-native";

export const styles = StyleSheet.create({
  amountRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingTop: 4,
  },
  rupee: { fontSize: 40, fontWeight: "600", marginRight: 4 },
  amount: {
    fontSize: 56,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
    minWidth: 80,
    textAlign: "center",
  },
  what: { borderRadius: 14, padding: 16, fontSize: 17, borderWidth: 1.5 },
  need: { fontSize: 13, marginHorizontal: 16 },
  line: { height: StyleSheet.hairlineWidth, marginLeft: 16 },
  splitRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  hint: { fontSize: 13, marginTop: -6, marginHorizontal: 16 },
  dateRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
});
