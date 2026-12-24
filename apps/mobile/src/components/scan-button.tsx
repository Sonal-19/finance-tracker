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

const ScanButtonView = FtScanButton
  ? requireNativeView<NativeProps>("FtScanButton")
  : null;

const SIZE = 44;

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
