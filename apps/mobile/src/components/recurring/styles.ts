import { StyleSheet } from "react-native";

export const styles = StyleSheet.create({
  segment: { width: "100%", height: 36 },
  amountRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 4,
  },
  rupee: { fontSize: 36, fontWeight: "600", marginRight: 4 },
  amount: {
    fontSize: 48,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
    minWidth: 80,
    textAlign: "center",
  },
  formRow: {
    paddingHorizontal: 16,
    paddingVertical: 6,
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  sep: { borderTopWidth: StyleSheet.hairlineWidth },
});
