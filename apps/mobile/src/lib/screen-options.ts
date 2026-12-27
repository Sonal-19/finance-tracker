import type { NativeStackNavigationOptions } from "expo-router";

import { ANDROID, IOS } from "./platform";

export const sheet: NativeStackNavigationOptions = ANDROID
  ? {
      presentation: "formSheet",
      sheetAllowedDetents: "fitToContents",
      sheetElevation: 24,
      // With react-native-screens' animated resize a sheet never grows back after it shrank.
      sheetResizeAnimationEnabled: false,
    }
  : {
      presentation: "formSheet",
      sheetAllowedDetents: [1],
      sheetGrabberVisible: true,
      sheetCornerRadius: 28,
    };

export const list = (title: string): NativeStackNavigationOptions => ({
  title,
  headerShown: true,
  headerLargeTitle: true,
  headerLargeTitleShadowVisible: false,
  headerShadowVisible: false,
  headerBackButtonDisplayMode: "minimal",
});

export const zoomed = (title: string): NativeStackNavigationOptions =>
  IOS
    ? {
        title: "",
        headerShown: true,
        headerLargeTitle: false,
        headerShadowVisible: false,
        headerBackButtonDisplayMode: "minimal",
      }
    : list(title);

export const full: NativeStackNavigationOptions = {
  presentation: "fullScreenModal",
  animation: "fade",
  statusBarStyle: "light",
};

export const link: NativeStackNavigationOptions = {
  headerShown: true,
  title: "",
  headerBackButtonDisplayMode: "minimal",
  headerShadowVisible: false,
};
