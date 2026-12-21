import { type Href, router } from "expo-router";
import { StyleSheet } from "react-native";

import { NativeButton } from "@/components/native/button";
import type { SFSymbol } from "@/components/symbol";

/**
 * The next step under an empty state ("No bills yet" → "Add a bill"), so
 * an empty screen is never a dead end. Give `href` to open a screen, or
 * `onPress` for anything else.
 */
export function EmptyAction(props: {
  label: string;
  icon?: SFSymbol;
  href?: Href;
  onPress?: () => void;
}) {
  return (
    <NativeButton
      label={props.label}
      symbol={props.icon ?? "plus"}
      size="regular"
      onPress={() => {
        if (props.onPress) props.onPress();
        else if (props.href) router.push(props.href);
      }}
      style={styles.btn}
    />
  );
}

const styles = StyleSheet.create({
  btn: { alignSelf: "center", marginTop: 4, marginBottom: 8 },
});
