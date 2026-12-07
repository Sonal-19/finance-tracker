import type { ComponentProps } from "react";
import { ScrollView } from "react-native";
import { useSheetFit } from "@/lib/sheet-fit";

/**
 * The root ScrollView of a form sheet. Same props as ScrollView; on Android
 * it caps itself to the part of the sheet on screen so a long form scrolls
 * instead of being clipped (`lib/sheet-fit.ts`).
 */
export function SheetScrollView(props: ComponentProps<typeof ScrollView>) {
  const { ref, style, measure } = useSheetFit();
  return (
    <ScrollView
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
