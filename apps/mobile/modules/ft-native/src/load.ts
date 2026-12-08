import { requireOptionalNativeModule } from "expo";
import { Platform } from "react-native";

/**
 * One native module of this package by its `Name(...)`, or null where it
 * doesn't exist: the web, the other platform for a one-platform module (see
 * expo-module.config.json), and builds made before it was added.
 */
export function load<T extends object>(name: string): T | null {
  return Platform.OS === "ios" || Platform.OS === "android"
    ? requireOptionalNativeModule<T>(name)
    : null;
}
