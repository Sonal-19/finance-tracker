import type { ComponentProps } from "react";
import { ScrollView } from "react-native";

import { useSheetFit } from "@/lib/sheet-fit";

export function SheetScrollView(props: ComponentProps<typeof ScrollView>) {
  const { ref, style, measure } = useSheetFit();
  return (
    <ScrollView
      nestedScrollEnabled
      {...props}
      ref={ref}
      style={[props.style, style]}
      onContentSizeChange={(w, h) => {
        measure();
        props.onContentSizeChange?.(w, h);
      }}
    />
  );
}
