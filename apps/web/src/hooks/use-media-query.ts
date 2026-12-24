import { useSyncExternalStore } from "react";

function useMediaQuery(query: string, serverValue = false) {
  return useSyncExternalStore(
    (onChange) => {
      const mql = window.matchMedia(query);
      mql.addEventListener("change", onChange);
      return () => mql.removeEventListener("change", onChange);
    },
    () => window.matchMedia(query).matches,
    () => serverValue,
  );
}

export const useIsTouch = () => useMediaQuery("(pointer: coarse)");

export const useLiteMotion = () =>
  useMediaQuery(
    "(pointer: coarse), (max-width: 767px), (prefers-reduced-motion: reduce)",
    true,
  );

export const useIsMobile = () => useMediaQuery("(max-width: 767px)");
