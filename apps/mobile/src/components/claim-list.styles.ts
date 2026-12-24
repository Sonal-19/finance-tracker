import { StyleSheet } from "react-native";

export const styles = StyleSheet.create({
  head: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    paddingRight: 4,
  },
  intro: { fontSize: 13, marginHorizontal: 4 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingHorizontal: 16,
    paddingVertical: 12,
    minHeight: 52,
  },
  rowText: { flex: 1, gap: 2 },
  clear: { paddingRight: 126 },
  more: {
    position: "absolute",
    right: 6,
    top: 0,
    bottom: 0,
    flexDirection: "row",
    alignItems: "center",
  },
  claim: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
});
