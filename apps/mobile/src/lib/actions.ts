import { Alert } from "react-native";

import { haptic } from "./haptics";

/** Deletes are never one-tap: a swipe or menu only gets you here. */
export function confirmDelete(id: number, remove: (id: number) => void) {
  haptic("warning");
  Alert.alert("Delete this transaction?", "This can't be undone.", [
    { text: "Cancel", style: "cancel" },
    { text: "Delete", style: "destructive", onPress: () => remove(id) },
  ]);
}
