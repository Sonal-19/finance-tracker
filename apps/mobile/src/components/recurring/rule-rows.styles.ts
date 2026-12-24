import { StyleSheet } from "react-native";

export const styles = StyleSheet.create({
  text: { flex: 1, gap: 2 },
  summary: { flexDirection: "row", gap: 10 },
  tile: { flex: 1, borderRadius: 16, padding: 14, gap: 4 },
  tileLabel: { fontSize: 13, fontWeight: "500" },
  tileValue: { fontSize: 22, fontWeight: "700", fontVariant: ["tabular-nums"] },
  invite: { borderRadius: 16, padding: 14, gap: 10 },
  inviteTop: { flexDirection: "row", gap: 12, alignItems: "center" },
  inviteButtons: { flexDirection: "row", gap: 8, justifyContent: "flex-end" },
  empty: {
    alignItems: "center",
    gap: 10,
    paddingVertical: 40,
    paddingHorizontal: 20,
  },
  emptyTitle: { fontSize: 20, fontWeight: "700" },
  emptyBody: { fontSize: 15, textAlign: "center", lineHeight: 21 },
  cta: { alignSelf: "center", marginTop: 8 },
  foot: { fontSize: 13, marginHorizontal: 4, marginTop: 4 },
});
