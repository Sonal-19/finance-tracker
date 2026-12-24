import {
  ANDROID_PACKAGE,
  APP_SCHEME,
  APP_STORE_URL,
  IOS_APP_LIVE,
  PLAY_STORE_URL,
} from "$/lib/utils/app-stores";
import { X } from "lucide-react";
import { useEffect, useState } from "react";

const ANDROID_OPEN_URL = `intent://open#Intent;scheme=${APP_SCHEME};package=${ANDROID_PACKAGE};S.browser_fallback_url=${encodeURIComponent(PLAY_STORE_URL)};end`;

const DISMISS_KEY = "ft-app-banner-dismissed-at";
const DISMISS_FOR_MS = 7 * 24 * 60 * 60 * 1000;

type Platform = "android" | "ios";

function detectPlatform(): Platform | null {
  if (window.matchMedia?.("(display-mode: standalone)").matches) return null;
  const ua = navigator.userAgent;
  if (/Android/i.test(ua)) return "android";
  const isIOS =
    /iPhone|iPad|iPod/i.test(ua) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  if (isIOS && IOS_APP_LIVE) {
    const isSafari = !/CriOS|FxiOS|EdgiOS|OPiOS|GSA|FBAN|FBAV|Instagram/i.test(
      ua,
    );
    return isSafari ? null : "ios";
  }
  return null;
}

function recentlyDismissed() {
  try {
    const at = Number(localStorage.getItem(DISMISS_KEY));
    return !!at && Date.now() - at < DISMISS_FOR_MS;
  } catch {
    return false;
  }
}

export function AppInstallBanner() {
  const [platform, setPlatform] = useState<Platform | null>(null);

  useEffect(() => {
    if (!recentlyDismissed()) setPlatform(detectPlatform());
  }, []);

  if (!platform) return null;

  const dismiss = () => {
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      // Storage blocked: it just shows again next visit.
    }
    setPlatform(null);
  };

  const android = platform === "android";

  return (
    <section
      aria-label="Get the SpentOwl app"
      className="fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+0.75rem)] z-60 flex items-center gap-3 rounded-2xl border border-border bg-card p-3 text-card-foreground shadow-xl md:hidden"
    >
      <button
        type="button"
        onClick={dismiss}
        aria-label="Close"
        className="shrink-0 cursor-pointer rounded-full p-1 text-muted-foreground hover:text-foreground"
      >
        <X className="size-4" aria-hidden="true" />
      </button>
      <img
        src="/pwa-192.png"
        alt=""
        width={44}
        height={44}
        className="size-11 shrink-0 rounded-xl"
      />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold leading-tight">SpentOwl</p>
        <p className="truncate text-xs text-muted-foreground">
          Free on {android ? "Google Play" : "the App Store"}
        </p>
      </div>
      <a
        href={android ? ANDROID_OPEN_URL : APP_STORE_URL}
        target={android ? undefined : "_blank"}
        rel="noopener noreferrer"
        className="shrink-0 rounded-full bg-primary px-4 py-1.5 text-sm font-semibold text-primary-foreground"
      >
        Get
      </a>
    </section>
  );
}
