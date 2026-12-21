import { toast } from "sonner";

import { haptic } from "@/lib/haptics";
import { useOutbox } from "@/lib/offline/outbox";

export function onError(e: Error) {
  haptic("error");
  toast.error(e.message);
}

/** Toast for a change that went into the outbox. */
export function savedToast(
  message: string,
  opts?: Parameters<typeof toast.success>[1],
) {
  haptic("success");
  toast.success(message, {
    ...opts,
    description:
      navigator.onLine && useOutbox.getState().online
        ? opts?.description
        : "Saved on this device. It syncs when you're back online.",
  });
}
