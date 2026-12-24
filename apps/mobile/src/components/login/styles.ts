import { StyleSheet } from "react-native";

export const styles = StyleSheet.create({
  flex: { flex: 1 },
  body: { flexGrow: 1, justifyContent: "center", padding: 24, gap: 12 },
  close: { position: "absolute", top: 8, right: 16, zIndex: 1 },
  header: { alignItems: "center", gap: 8, marginBottom: 12 },
  mark: {
    width: 84,
    height: 84,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 8,
    borderCurve: "continuous",
  },
  owl: { width: 60, height: 64 },
  title: { fontSize: 28, fontWeight: "700", textAlign: "center" },
  subtitle: { fontSize: 15, textAlign: "center", lineHeight: 21 },
  segment: { height: 34, marginBottom: 4 },
  input: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 17,
  },
  note: { fontSize: 15, lineHeight: 21 },
  error: { fontSize: 15 },
  or: { flexDirection: "row", alignItems: "center", gap: 10 },
  rule: { flex: 1, height: StyleSheet.hairlineWidth },
  link: { alignSelf: "center" },
  legal: { fontSize: 12, textAlign: "center", lineHeight: 17 },
});
