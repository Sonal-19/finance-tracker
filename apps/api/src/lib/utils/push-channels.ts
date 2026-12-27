// Ids are permanent on a device once created: rename `name` freely, never change an `id`.
export const PUSH_CHANNELS = [
  {
    id: "chat",
    name: "Chat messages",
    description: "New messages from people you split with",
  },
  {
    id: "shared",
    name: "Shared expenses",
    description:
      "Splits and shared recurring entries added or changed by others",
  },
  {
    id: "payment",
    name: "Payments to confirm",
    description: "Someone says they paid you",
  },
  {
    id: "recurring",
    name: "Recurring entries",
    description: "Upcoming recurring bills and income",
  },
  {
    id: "reminder",
    name: "Reminders",
    description: "Reminders you set",
  },
  {
    id: "agent",
    name: "Agent access",
    description: "An AI agent asks to use your account or delete something",
  },
  {
    id: "default",
    name: "Other",
    description: "Test notifications and anything else",
  },
] as const;

export type PushChannel = (typeof PUSH_CHANNELS)[number]["id"];

export function channelForKind(kind: string): PushChannel {
  return PUSH_CHANNELS.some((c) => c.id === kind && kind !== "default")
    ? (kind as PushChannel)
    : "default";
}
