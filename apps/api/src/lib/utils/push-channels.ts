/**
 * Android notification channels: one per kind of push, so people can turn
 * each off in the system's app settings. The app creates them
 * (apps/mobile/src/lib/push.ts) and FCM sends each push to its channel
 * (fcm-service.ts). iOS has no equivalent.
 *
 * Ids are permanent on a device once created: rename `name` freely, never
 * reuse or change an `id`. "default" is the channel older app versions made,
 * kept for tests and anything without a better home.
 */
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
    id: "default",
    name: "Other",
    description: "Test notifications and anything else",
  },
] as const;

export type PushChannel = (typeof PUSH_CHANNELS)[number]["id"];

/** The channel for an inbox notification's kind. */
export function channelForKind(kind: string): PushChannel {
  return PUSH_CHANNELS.some((c) => c.id === kind && kind !== "default")
    ? (kind as PushChannel)
    : "default";
}
