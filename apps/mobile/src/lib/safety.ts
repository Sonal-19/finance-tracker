import { router } from "expo-router";
import { Alert, Linking } from "react-native";

import { api, call } from "./api";
import { queryClient } from "./cache";
import { haptic } from "./haptics";

/**
 * Report and block in chat (App Store guideline 1.2 for user-generated
 * content). A report goes to support by email with the messages quoted;
 * blocking uses `POST /api/profile/blocks`, which also ends a direct chat
 * (rooms need both sides tagged and not blocked).
 */
export const SUPPORT_EMAIL = "support@spentowl.com";

export async function reportChat(
  roomTitle: string,
  messages: { who: string; text: string }[],
) {
  const quoted = messages.length
    ? messages.map((m) => `${m.who}: ${m.text}`).join("\n")
    : "(no message selected)";
  const subject = `Report: chat with ${roomTitle}`;
  const body = `I'd like to report this chat.\n\nReason:\n\n\nMessages:\n${quoted}\n`;
  const url = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  try {
    await Linking.openURL(url);
  } catch {
    Alert.alert(
      "Report",
      `Email ${SUPPORT_EMAIL} with what happened. We review every report within 24 hours and remove content or accounts that break our terms.`,
    );
  }
}

export function confirmBlock(username: string, name: string) {
  haptic("warning");
  Alert.alert(
    `Block ${name}?`,
    "They won't be able to message you or tag you on splits. You can unblock them later from the web app.",
    [
      { text: "Cancel", style: "cancel" },
      {
        text: "Block",
        style: "destructive",
        onPress: async () => {
          try {
            await call(api.profile.blocks.post({ username }));
            haptic("success");
            await queryClient.invalidateQueries({ queryKey: ["chat"] });
            if (router.canGoBack()) router.back();
          } catch (e) {
            haptic("error");
            Alert.alert("Couldn't block", (e as Error).message);
          }
        },
      },
    ],
  );
}
