import { requireOptionalNativeModule } from "expo";
import { Platform } from "react-native";

export function load<T extends object>(name: string): T | null {
  return Platform.OS === "ios" || Platform.OS === "android"
    ? requireOptionalNativeModule<T>(name)
    : null;
}
