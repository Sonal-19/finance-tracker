/**
 * `Link` for rows with a touch-and-hold menu. On iOS it is expo-router's own
 * (native preview + context menu). Android has no `Link.Menu`, so
 * `menu-link.android.tsx` turns the same `Link.Menu` / `Link.MenuAction`
 * children into a Material 3 dropdown on long press. Import `Link` from here
 * wherever a row has a `Link.Menu`.
 */
export { Link } from "expo-router";
