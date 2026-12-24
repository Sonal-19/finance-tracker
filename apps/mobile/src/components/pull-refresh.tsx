import { useState } from "react";
import { RefreshControl, type RefreshControlProps } from "react-native";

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
