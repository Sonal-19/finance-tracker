import { Host, ProgressView } from "@expo/ui/swift-ui";
import { progressViewStyle, tint } from "@expo/ui/swift-ui/modifiers";
import { View } from "react-native";

import { IN_SCROLL } from "@/components/native/in-scroll";

/**
 * A native linear progress bar: SwiftUI `ProgressView` on iOS, Material 3
 * `LinearProgressIndicator` on Android (`progress.android.tsx`). `value`
 * 0…1, drawn in `color`.
 */
export type NativeProgressProps = { value: number; color: string };

export function NativeProgress(props: NativeProgressProps) {
  return (
    <View style={{ height: 6, justifyContent: "center" }}>
      <Host {...IN_SCROLL} style={{ flex: 1 }}>
        <ProgressView
          value={Math.max(0, Math.min(1, props.value))}
          modifiers={[progressViewStyle("linear"), tint(props.color)]}
        />
      </Host>
    </View>
  );
}
