import type { NotificationContent } from "expo-notifications";
import { router } from "expo-router";
import { Alert } from "react-native";

import { queryClient } from "./cache";

let onAgents = false;
export function agentsOpen() {
  onAgents = true;
  return () => {
    onAgents = false;
  };
}

export const isAgentAlert = ({ data }: NotificationContent) =>
  data?.url === "/agents";

export function alertAgent(content: NotificationContent) {
  if (!isAgentAlert(content)) return;
  const { title, body } = content;
  void queryClient.invalidateQueries({ queryKey: ["agents"] });
  if (onAgents) return;
  Alert.alert(title ?? "An agent needs your answer", body ?? undefined, [
    { text: "Not now", style: "cancel" },
    { text: "Review", onPress: () => router.push("/agents") },
  ]);
}
