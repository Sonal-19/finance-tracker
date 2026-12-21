import { requireNativeView } from "expo";
import { Stack } from "expo-router";
import type { NativeSyntheticEvent, ViewProps } from "react-native";

import { openScan } from "@/components/account-needed";
import { GLOW } from "@/components/scan/geometry";
import { haptic } from "@/lib/haptics";
import { canScan, canUseCamera } from "@/lib/receipt";
import { useToolbarIcon } from "@/lib/toolbar-icons";

import { FtScanButton } from "../../modules/ft-native";

type Source = "camera" | "photos";
type NativeProps = ViewProps & {
  color: string;
  camera: boolean;
  label: string;
  onPick: (e: NativeSyntheticEvent<{ source: Source; held: boolean }>) => void;
};

/** The iPhone's own view (modules/ft-native/ios/ScanButton); null on
 * Android and in builds made before it. */
const ScanButtonView = FtScanButton
  ? requireNativeView<NativeProps>("FtScanButton")
  : null;

/** Size of a nav-bar circle on iOS 26. */
const SIZE = 44;

/**
 * The AI scan in the nav bar of Home and Transactions, on its own at the
 * far right: a clear Liquid Glass circle with a tinted sparkle (a photo of
 * a bill → a filled-in entry). Tap: a native menu, Scan with camera ·
 * Choose a photo (`openScan` opens it over this screen; the scan screen
 * only comes up with a photo). Touch and hold: straight into the camera.
 * Null where this phone can't scan.
 *
 * iPhone: a native view of its own in `Stack.Toolbar.View` (UIKit's bar
 * menus open on tap-down, so a hold couldn't be told apart). Android: a
 * `Stack.Toolbar.Menu` with the same two choices.
 *
 * A hook that returns the toolbar element itself: the toolbar only takes
 * its own item types as direct children. Put it last.
 */
export function useScanButton() {
  const icon = useToolbarIcon("sparkles");
  const cameraIcon = useToolbarIcon("doc.viewfinder");
  const photoIcon = useToolbarIcon("photo.on.rectangle");
  if (!canScan()) return null;
  const camera = canUseCamera();

  if (ScanButtonView)
    return (
      <Stack.Toolbar.View hidesSharedBackground>
        <ScanButtonView
          style={{ width: SIZE, height: SIZE }}
          color={GLOW[1]}
          camera={camera}
          label="Scan a bill with AI"
          onPick={(e) => {
            const { source, held } = e.nativeEvent;
            // The hold already buzzed natively.
            if (!held) haptic("medium");
            void openScan({ source });
          }}
        />
      </Stack.Toolbar.View>
    );

  return (
    <Stack.Toolbar.Menu
      icon={icon}
      tintColor={GLOW[1]}
      separateBackground
      accessibilityLabel="Scan a bill with AI"
    >
      {camera ? (
        <Stack.Toolbar.MenuAction
          icon={cameraIcon}
          onPress={() => {
            haptic("medium");
            void openScan({ source: "camera" });
          }}
        >
          Scan with camera
        </Stack.Toolbar.MenuAction>
      ) : null}
      <Stack.Toolbar.MenuAction
        icon={photoIcon}
        onPress={() => {
          haptic("medium");
          void openScan({ source: "photos" });
        }}
      >
        Choose a photo
      </Stack.Toolbar.MenuAction>
    </Stack.Toolbar.Menu>
  );
}
