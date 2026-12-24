import { Alert } from "react-native";
import { create } from "zustand";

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
