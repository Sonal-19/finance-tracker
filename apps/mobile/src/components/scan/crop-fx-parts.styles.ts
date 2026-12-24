import { StyleSheet } from "react-native";

export const styles = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: "#000" },
  ghost: { position: "absolute", overflow: "hidden" },
  layer: {
    position: "absolute",
    left: 0,
    top: 0,
    overflow: "hidden",
    transformOrigin: "left top",
    backfaceVisibility: "hidden",
  },
  sheen: { position: "absolute", top: 0, bottom: 0, left: 0 },
  head: {
    position: "absolute",
    left: 0,
    top: 0,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: "rgba(255,255,255,0.95)",
    boxShadow: "0 0 14px #ff4fd8, 0 0 28px #a35cff",
  },
  dot: {
    position: "absolute",
    left: 0,
    top: 0,
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2.5,
    backgroundColor: "#fff",
  },
  speck: { position: "absolute", left: 0, top: 0 },
});
