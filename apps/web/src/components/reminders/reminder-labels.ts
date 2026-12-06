import type { Reminder } from "@/hooks/use-reminders";

export const REPEAT_LABEL: Record<Reminder["repeat"], string> = {
  once: "Once",
  daily: "Every day",
  weekly: "Every week",
  monthly: "Every month",
  yearly: "Every year",
};
