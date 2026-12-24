import { toast } from "sonner";
import { registerSW } from "virtual:pwa-register";
import { create } from "zustand";

import { useOutbox } from "./offline/outbox";

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

interface PwaState {
  installEvent: InstallPromptEvent | null;
  needRefresh: boolean;
  update: () => void;
}

export const usePwa = create<PwaState>(() => ({
  installEvent: null,
  needRefresh: false,
  update: () => window.location.reload(),
}));

export const isStandalone = () =>
  window.matchMedia("(display-mode: standalone)").matches ||
  (navigator as { standalone?: boolean }).standalone === true;

export const isIOS = () =>
  /iPad|iPhone|iPod/.test(navigator.userAgent) ||
  (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

export const canOfferInstall = (s: PwaState) =>
  !isStandalone() && (!!s.installEvent || isIOS());

export async function installApp() {
  const e = usePwa.getState().installEvent;
  if (!e) return "unavailable" as const;
  await e.prompt();
  const { outcome } = await e.userChoice;
  usePwa.setState({ installEvent: null });
  return outcome;
}

let listening = false;

function syncIdle() {
  const s = useOutbox.getState();
  return s.hydrated && !s.syncing && !s.ops.some((o) => o.status === "pending");
}

export function listenForInstall() {
  if (listening) return;
  listening = true;
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    usePwa.setState({ installEvent: e as InstallPromptEvent });
  });
  window.addEventListener("appinstalled", () => {
    usePwa.setState({ installEvent: null });
    toast.success("Installed. Open SpentOwl from your home screen or dock.");
  });

  const updateSW = registerSW({
    onNeedRefresh() {
      const apply = () => void updateSW(true);
      usePwa.setState({ needRefresh: true, update: apply });
      const applyUnseen = () => {
        if (document.visibilityState === "hidden" && syncIdle()) apply();
      };
      document.addEventListener("visibilitychange", applyUnseen);
      if (document.visibilityState === "hidden" && syncIdle()) {
        apply();
        return;
      }
      toast("A new version is ready", {
        description: "Reload to get the latest. Unsynced changes are kept.",
        duration: Number.POSITIVE_INFINITY,
        action: { label: "Reload", onClick: () => void updateSW(true) },
      });
    },
    onOfflineReady() {
      toast.success("Ready to work offline");
    },
    onRegisteredSW(_url, registration) {
      if (!registration) return;
      let lastCheck = Date.now();
      const check = () => {
        if (!navigator.onLine || Date.now() - lastCheck < 60_000) return;
        lastCheck = Date.now();
        registration.update().catch(() => {});
      };
      window.addEventListener("online", check);
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") check();
      });
      setInterval(check, 60 * 60_000);
    },
  });
}
