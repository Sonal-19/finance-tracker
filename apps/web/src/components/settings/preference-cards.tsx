import { InstallButton } from "@/components/app/install-app";
import { SectionCard } from "@/components/app/section-card";
import { Segmented } from "@/components/common/segmented";
import { useSaveUserConfig, useUserConfig } from "@/hooks/use-user-config";
import { haptic, setHapticsEnabled } from "@/lib/haptics";
import { canOfferInstall, isStandalone, usePwa } from "@/lib/pwa";

// Preferences that save as soon as they're picked (no form to submit).

/** What the dashboard leads with, and where the balances strip goes. */
export function DashboardCard() {
  const config = useUserConfig().data;
  const save = useSaveUserConfig();
  if (!config) return null;
  const { HERO, ACCOUNTS } = config.DASHBOARD;
  return (
    <SectionCard title="Dashboard">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm">
            <span className="block font-medium">Top card</span>
            <span className="block text-muted-foreground">
              What the dashboard opens with.
            </span>
          </span>
          <Segmented
            size="sm"
            value={HERO}
            onChange={(v) => save.mutate({ DASHBOARD: { HERO: v } })}
            options={[
              { value: "spending", label: "Spending" },
              { value: "balance", label: "Total balance" },
            ]}
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm">
            <span className="block font-medium">Payment method balances</span>
            <span className="block text-muted-foreground">
              The row of balances per account.
            </span>
          </span>
          <Segmented
            size="sm"
            value={ACCOUNTS}
            onChange={(v) => save.mutate({ DASHBOARD: { ACCOUNTS: v } })}
            options={[
              { value: "top", label: "Top" },
              { value: "bottom", label: "Bottom" },
              { value: "hidden", label: "Hidden" },
            ]}
          />
        </div>
      </div>
    </SectionCard>
  );
}

/** Online / last seen and read receipts in chats. Both on by default and,
 * like WhatsApp, both ways: hide yours and you don't see anyone else's. */
export function ChatPrivacyCard() {
  const config = useUserConfig().data;
  const save = useSaveUserConfig();
  if (!config) return null;
  const { PRESENCE, READ_RECEIPTS } = config.CHAT;
  const options = [
    { value: "shown" as const, label: "On" },
    { value: "hidden" as const, label: "Off" },
  ];
  return (
    <SectionCard title="Chat privacy">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="min-w-0 flex-1 text-sm">
            <span className="block font-medium">Online & last seen</span>
            <span className="block text-muted-foreground">
              {PRESENCE === "shown"
                ? "People you chat with see when you're online and when you were last here."
                : "Hidden. You can't see anyone else's either."}
            </span>
          </span>
          <Segmented
            size="sm"
            value={PRESENCE}
            onChange={(v) => save.mutate({ CHAT: { PRESENCE: v } })}
            options={options}
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="min-w-0 flex-1 text-sm">
            <span className="block font-medium">Read receipts</span>
            <span className="block text-muted-foreground">
              {READ_RECEIPTS === "shown"
                ? "Bold double ticks show who has read your messages, and others see when you've read theirs."
                : "Off. Others don't see when you read, and you don't see when they read. Delivered ticks still show."}
            </span>
          </span>
          <Segmented
            size="sm"
            value={READ_RECEIPTS}
            onChange={(v) => save.mutate({ CHAT: { READ_RECEIPTS: v } })}
            options={options}
          />
        </div>
      </div>
    </SectionCard>
  );
}

/** Haptics and swipe actions on phones and tablets. Both on by default. */
export function GesturesCard() {
  const config = useUserConfig().data;
  const save = useSaveUserConfig({ quiet: true });
  if (!config) return null;
  const { HAPTICS, SWIPE } = config.GESTURES;
  const options = [
    { value: "on" as const, label: "On" },
    { value: "off" as const, label: "Off" },
  ];
  return (
    <SectionCard title="Touch & gestures">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="min-w-0 flex-1 text-sm">
            <span className="block font-medium">Haptic feedback</span>
            <span className="block text-muted-foreground">
              A light buzz on long press, swipe, save and errors. Android phones
              vibrate; on iPhone Safari allows a tick only for some taps.
            </span>
          </span>
          <Segmented
            size="sm"
            value={HAPTICS}
            onChange={(v) => {
              setHapticsEnabled(v === "on");
              if (v === "on") haptic("success");
              save.mutate({ GESTURES: { HAPTICS: v } });
            }}
            options={options}
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="min-w-0 flex-1 text-sm">
            <span className="block font-medium">Swipe actions</span>
            <span className="block text-muted-foreground">
              Swipe a transaction or split left to show Edit and Delete. Long
              press (or right-click) any row for every action, either way.
            </span>
          </span>
          <Segmented
            size="sm"
            value={SWIPE}
            onChange={(v) => save.mutate({ GESTURES: { SWIPE: v } })}
            options={options}
          />
        </div>
      </div>
    </SectionCard>
  );
}

/** Install as an app (or confirm it already is). */
export function AppCard() {
  const available = usePwa(canOfferInstall);
  return (
    <SectionCard title="App">
      <p className="mb-3 text-sm text-muted-foreground">
        {isStandalone()
          ? "You're using the installed app. It opens straight to your dashboard and works with no connection."
          : available
            ? "Install SpentOwl to open it like any other app, from your home screen or dock. It keeps working offline and syncs when you're back."
            : "Works offline in this browser. To install it, use a browser that supports installing web apps (Chrome, Edge, or Safari on iPhone and Mac)."}
      </p>
      <InstallButton className="sm:w-auto" />
    </SectionCard>
  );
}
