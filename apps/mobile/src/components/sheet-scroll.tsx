import type { ComponentProps } from "react";
import { ScrollView } from "react-native";

import { useSheetFit } from "@/lib/sheet-fit";

/**
 * The root ScrollView of a form sheet. Same props as ScrollView; on Android
 * it caps itself to the part of the sheet on screen so a long form scrolls
 * instead of being clipped (`lib/sheet-fit.ts`).
 *
 * `nestedScrollEnabled` (Android): Material's bottom sheet only lets a
 * scroll view it can see as nested-scrolling take the drag. Without it, a
 * drag down on a scrolled form closed the sheet at once; with it, the form
 * scrolls back to the top (header and handle in view) and only a drag from
 * there closes it, as on iOS.
 */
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
