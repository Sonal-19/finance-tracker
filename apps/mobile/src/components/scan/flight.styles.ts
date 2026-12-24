import { StyleSheet } from "react-native";

import { GLOW } from "./geometry";

export const TEXT_BOX = 360;

export const styles = StyleSheet.create({
  rim: {
    position: "absolute",
    left: -3,
    right: -3,
    top: -3,
    bottom: -3,
    borderRadius: 20,
    overflow: "hidden",
    boxShadow: "0 0 28px rgba(163,92,255,0.75)",
    alignItems: "center",
    justifyContent: "center",
  },
  rimSpin: { width: "220%", aspectRatio: 1 },
  sweep: { position: "absolute", left: 0, right: 0, height: "22%" },
  word: { position: "absolute", borderRadius: 3 },
  flight: { position: "absolute", left: 0, top: 0 },
  plate: {
    marginLeft: -3,
    marginTop: -2,
    padding: 2,
    paddingHorizontal: 3,
    borderRadius: 5,
    backgroundColor: "rgba(255,255,255,0.92)",
  },
  flightText: {
    position: "absolute",
    left: 0,
    top: 0,
    width: TEXT_BOX,
    textAlign: "center",
    fontWeight: "800",
    textShadowColor: GLOW[1],
    textShadowRadius: 12,
  },
  spark: {
    position: "absolute",
    left: 0,
    top: 0,
    width: 6,
    height: 6,
    borderRadius: 3,
  },
});
