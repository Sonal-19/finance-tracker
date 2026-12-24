import { unstable_getMaterialSymbolSourceAsync } from "expo-symbols";
import { useEffect } from "react";
import type { ImageSourcePropType } from "react-native";
import { create } from "zustand";

import { mdFor } from "@/lib/md-symbols";

const android = process.env.EXPO_OS === "android";

const useIcons = create<{ got: Record<string, ImageSourcePropType> }>(() => ({
  got: {},
}));
const pending = new Set<string>();

function load(sf: string) {
  if (pending.has(sf) || useIcons.getState().got[sf]) return;
  pending.add(sf);
  void unstable_getMaterialSymbolSourceAsync(mdFor(sf), 24, "#ffffff")
    .then((src) => {
      if (src) useIcons.setState((s) => ({ got: { ...s.got, [sf]: src } }));
    })
    .finally(() => pending.delete(sf));
}

export function useToolbarIcon<T extends string>(sf: T) {
  const src = useIcons((s) => (android ? s.got[sf] : undefined));
  useEffect(() => {
    if (android) load(sf);
  }, [sf]);
  return (android ? src : sf) as T;
}
