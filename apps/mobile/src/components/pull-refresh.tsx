import { useState } from "react";
import { RefreshControl, type RefreshControlProps } from "react-native";

/**
 * Pull to refresh that only spins for the user's own pull. Binding
 * `refreshing` to a query's `isRefetching` shows the spinner on every
 * background refetch, which pushes the list down 60pt and iOS can leave it
 * there (the gap above a screen's title).
 */
export function PullRefresh(
  props: Omit<RefreshControlProps, "refreshing" | "onRefresh"> & {
    onRefresh: () => unknown;
  },
) {
  const { onRefresh, ...rest } = props;
  const [pulling, setPulling] = useState(false);
  return (
    <RefreshControl
      {...rest}
      refreshing={pulling}
      onRefresh={async () => {
        setPulling(true);
        try {
          await onRefresh();
        } finally {
          setPulling(false);
        }
      }}
    />
  );
}
