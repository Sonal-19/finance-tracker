import { Stack } from "expo-router";
import { openScan } from "@/components/account-needed";
import { GLOW } from "@/components/scan/geometry";
import { haptic } from "@/lib/haptics";
import { canScan } from "@/lib/receipt";
import { useToolbarIcon } from "@/lib/toolbar-icons";

/**
 * The AI scan in the nav bar of Home and Transactions: a filled, tinted
 * Liquid Glass button on its own at the far right (a photo of a bill → a
 * filled-in entry). Opens the scan screen (camera or photo). Null where
 * this phone can't scan.
 *
 * A hook that returns the `Stack.Toolbar.Button` element itself: the
 * toolbar only takes its own item types as direct children. Put it last.
 */
export function useScanButton() {
  const icon = useToolbarIcon("sparkles");
  if (!canScan()) return null;
  return (
    <Stack.Toolbar.Button
      icon={icon}
      variant="prominent"
      tintColor={GLOW[1]}
      separateBackground
      accessibilityLabel="Scan a bill with AI"
      onPress={() => {
        haptic("medium");
        openScan();
      }}
    />
  );
}
