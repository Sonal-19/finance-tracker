import { Bell, BellOff, BellRing, Send } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { SectionCard } from "@/components/app/section-card";
import { Button } from "@/components/ui/button";
import { useTestPush } from "@/hooks/use-reminders";
import { disablePush, enablePush, type PushState, pushState } from "@/lib/push";

/* ---------------- settings & upcoming ---------------- */

const PUSH_TEXT: Record<PushState, string> = {
  on: "This device gets reminders even when the app is closed.",
  off: "Turn on to get reminders on this device when the app is closed.",
  blocked:
    "Notifications are blocked for this site. Allow them in the browser's site settings, then come back.",
  unsupported:
    "This browser can't show notifications from the app. On iPhone, add the app to your Home Screen first. Reminders still appear in the Notifications tab.",
  unconfigured:
    "Notifications aren't set up on the server yet. Reminders still appear in the Notifications tab.",
};

/**
 * On the Notifications tab: asks to turn notifications on for this device
 * when they aren't (or says how to unblock them). Hidden once on, when the
 * server has no push, or after "Not now" for this visit.
 */
export function PushPrompt() {
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    void pushState().then(setState);
  }, []);
  if (hidden || !state || state === "on" || state === "unconfigured")
    return null;
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-primary/30 bg-accent/40 p-4">
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground">
        <BellRing className="size-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-medium">
          {state === "off"
            ? "Turn on notifications"
            : state === "blocked"
              ? "Notifications are blocked"
              : "Notifications aren't available here"}
        </p>
        <p className="text-sm text-muted-foreground">
          {state === "off"
            ? "Get reminders, shared entries and changes from friends on this device, even when the app is closed."
            : PUSH_TEXT[state]}
        </p>
      </div>
      <div className="ml-auto flex shrink-0 gap-2">
        <Button variant="ghost" size="sm" onClick={() => setHidden(true)}>
          Not now
        </Button>
        {state === "off" && (
          <Button
            size="sm"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                const next = await enablePush();
                setState(next);
                if (next === "on") toast.success("Notifications are on");
              } catch (e) {
                toast.error(
                  e instanceof Error ? e.message : "Couldn't turn them on",
                );
              } finally {
                setBusy(false);
              }
            }}
          >
            <Bell /> Turn on
          </Button>
        )}
      </div>
    </div>
  );
}

export function PushCard() {
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  const test = useTestPush();
  useEffect(() => {
    void pushState().then(setState);
  }, []);
  return (
    <SectionCard
      title="Notifications on this device"
      action={
        state === "on" || state === "off" ? (
          <Button
            size="sm"
            variant={state === "on" ? "outline" : "default"}
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                if (state === "on") {
                  await disablePush();
                  setState("off");
                } else setState(await enablePush());
              } catch (e) {
                console.warn(e);
              } finally {
                setBusy(false);
              }
            }}
          >
            {state === "on" ? <BellOff /> : <Bell />}
            {state === "on" ? "Turn off" : "Turn on"}
          </Button>
        ) : null
      }
    >
      <p className="text-sm text-muted-foreground">
        {state ? PUSH_TEXT[state] : "Checking…"}
      </p>
      <Button
        variant="outline"
        size="sm"
        className="mt-3"
        disabled={test.isPending}
        onClick={() => test.mutate()}
      >
        <Send /> Send a test
      </Button>
    </SectionCard>
  );
}
