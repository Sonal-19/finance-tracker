import { LinearProgressIndicator } from "@expo/ui/jetpack-compose";
import { View } from "react-native";

import { ThemedHost } from "@/components/native/themed-host";
import { useColors } from "@/lib/theme";

import type { NativeProgressProps } from "./progress";

/** Material 3 linear progress in `color` on the app's border track. */
export function NativeProgress(props: NativeProgressProps) {
  const c = useColors();
  return (
    <View style={{ height: 6, justifyContent: "center" }}>
      <ThemedHost style={{ flex: 1 }}>
        <LinearProgressIndicator
          progress={Math.max(0, Math.min(1, props.value))}
          color={props.color}
          trackColor={c.border}
        />
      </ThemedHost>
    </View>
  );
}
