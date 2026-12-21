import {
  APP_STORE_URL,
  IOS_APP_LIVE,
  PLAY_STORE_URL,
} from "$/lib/utils/app-stores";
import { Apple, Play } from "lucide-react";

import { cn } from "@/lib/utils";

/**
 * "Get it on Google Play" / "Download on the App Store" pills. Until
 * `IOS_APP_LIVE`, the iPhone pill is a non-link "Coming soon".
 */
export function StoreBadges({ className }: { className?: string }) {
  const pill =
    "inline-flex items-center gap-2.5 rounded-xl border border-border bg-card px-4 py-2 text-card-foreground shadow-sm transition-transform";
  return (
    <div className={cn("flex flex-wrap items-center gap-3", className)}>
      <a
        href={`${PLAY_STORE_URL}&pcampaignid=web`}
        target="_blank"
        rel="noopener noreferrer"
        className={cn(pill, "hover:scale-[1.03] active:scale-[0.98]")}
      >
        <Play className="size-5 fill-current" aria-hidden="true" />
        <span className="flex flex-col leading-tight text-left">
          <span className="text-[10px] text-muted-foreground">Get it on</span>
          <span className="text-sm font-bold">Google Play</span>
        </span>
      </a>
      {IOS_APP_LIVE ? (
        <a
          href={APP_STORE_URL}
          target="_blank"
          rel="noopener noreferrer"
          className={cn(pill, "hover:scale-[1.03] active:scale-[0.98]")}
        >
          <Apple className="size-5 fill-current" aria-hidden="true" />
          <span className="flex flex-col leading-tight text-left">
            <span className="text-[10px] text-muted-foreground">
              Download on the
            </span>
            <span className="text-sm font-bold">App Store</span>
          </span>
        </a>
      ) : (
        <span className={cn(pill, "opacity-80")}>
          <Apple className="size-5 fill-current" aria-hidden="true" />
          <span className="flex flex-col leading-tight text-left">
            <span className="text-[10px] text-muted-foreground">iPhone</span>
            <span className="text-sm font-bold">Coming soon</span>
          </span>
        </span>
      )}
    </div>
  );
}
