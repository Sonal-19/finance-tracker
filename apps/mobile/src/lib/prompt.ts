import { Alert } from "react-native";
import { create } from "zustand";

/**
 * Ask for one line of text. iOS: the native `Alert.prompt`. Android has no
 * `Alert.prompt` (it silently does nothing), so the same request goes to
 * `<PromptHost />` (`components/prompt-host.tsx`), a Material dialog.
 * `onSubmit` gets the text; Cancel or dismissing calls nothing.
 */
export type PromptRequest = {
  title: string;
  message?: string;
  submitLabel: string;
  destructive?: boolean;
  initial?: string;
  secure?: boolean;
  keyboardType?: "default" | "email-address";
  onSubmit: (value: string) => void;
};

export const usePrompt = create<{ open: PromptRequest | null }>(() => ({
  open: null,
}));

export function promptText(req: PromptRequest) {
  if (process.env.EXPO_OS === "ios") {
    Alert.prompt(
      req.title,
      req.message,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: req.submitLabel,
          style: req.destructive ? "destructive" : "default",
          onPress: (v?: string) => req.onSubmit(v ?? ""),
        },
      ],
      req.secure ? "secure-text" : "plain-text",
      req.initial ?? "",
      req.keyboardType ?? "default",
    );
    return;
  }
  usePrompt.setState({ open: req });
}
