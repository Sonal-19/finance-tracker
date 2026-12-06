import { ActionSheetIOS } from "react-native";
import { create } from "zustand";

/**
 * A pick-one action sheet. iOS: the native ActionSheetIOS. Android has no
 * ActionSheetIOS, so the same request goes to `<ActionSheetHost />`
 * (`components/action-sheet-host.android.tsx`, a Material 3 bottom sheet).
 * Same options and callback on both; dismissing picks `cancelButtonIndex`.
 */
export type ActionSheetRequest = {
  title?: string;
  message?: string;
  options: string[];
  cancelButtonIndex?: number;
  destructiveButtonIndex?: number | number[];
};

type Pending = ActionSheetRequest & { onPick: (i: number) => void };

export const useActionSheet = create<{ open: Pending | null }>(() => ({
  open: null,
}));

export function showActionSheet(
  req: ActionSheetRequest,
  onPick: (index: number) => void,
) {
  if (process.env.EXPO_OS === "ios") {
    ActionSheetIOS.showActionSheetWithOptions(req, onPick);
    return;
  }
  useActionSheet.setState({ open: { ...req, onPick } });
}
