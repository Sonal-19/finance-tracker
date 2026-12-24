import { LinearProgressIndicator } from "@expo/ui/jetpack-compose";
import { View } from "react-native";

import { ThemedHost } from "@/components/native/themed-host";
import { useColors } from "@/lib/theme";

import type { NativeProgressProps } from "./progress";

export function NativeProgress(props: NativeProgressProps) {
  const c = useColors();
  return (
    <View style={{ height: 6, justifyContent: "center" }}>
      <ThemedHost style={{ flex: 1 }}>
        <LinearProgressIndicator
          progress={Math.max(0, Math.min(1, props.value))}
          color={props.color}
          trackColor={c.surface}
        />
      </ThemedHost>
    </View>
  );
}
