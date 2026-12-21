import { HelpCircle, LogOut, Monitor, Smartphone, Tablet } from "lucide-react";

import { confirm } from "@/components/common/confirm-dialog";
import { Button } from "@/components/ui/button";
import { type AdminSession, useRevokeSession } from "@/hooks/use-admin";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

import { ago, pill } from "./admin-common";

export function DeviceIcon({
  kind,
  className,
}: {
  kind: AdminSession["kind"];
  className?: string;
}) {
  const Icon =
    kind === "mobile"
      ? Smartphone
      : kind === "tablet"
        ? Tablet
        : kind === "desktop"
          ? Monitor
          : HelpCircle;
  return (
    <span
      className={cn(
        "grid size-10 shrink-0 place-items-center rounded-xl bg-accent text-accent-foreground",
        className,
      )}
    >
      <Icon className="size-5" />
    </span>
  );
}

type SessionLike = Pick<
  AdminSession,
  | "id"
  | "name"
  | "kind"
  | "ip"
  | "createdAt"
  | "lastSeenAt"
  | "expiresAt"
  | "current"
>;

/** One signed-in device, with a "Sign out" button when it's still live. */
export function SessionItem({
  session: s,
  ended,
  owner,
  canRevoke = true,
}: {
  session: SessionLike;
  /** Past session: no button, dimmed. */
  ended?: boolean;
  /** Shown under the device on the cross-user list. */
  owner?: React.ReactNode;
  /** False hides "Sign out" (no permission, or someone they can't manage). */
  canRevoke?: boolean;
}) {
  const revoke = useRevokeSession();
  return (
    <li
      className={cn(
        "flex items-center gap-3 px-4 py-3 sm:px-5",
        ended && "opacity-70",
      )}
    >
      <DeviceIcon kind={s.kind} />
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-1.5 font-medium">
          <span className="min-w-0 break-words">{s.name}</span>
          {s.current && (
            <span className={cn(pill, "bg-income/12 text-income")}>
              This device
            </span>
          )}
        </p>
        {owner}
        {/* Wraps rather than truncates: narrow phones leave this little room. */}
        <p className="text-xs break-words text-muted-foreground">
          {[
            s.ip,
            `signed in ${formatDate(s.createdAt)}`,
            ended ? null : `active ${ago(s.lastSeenAt)}`,
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </div>
      {!ended && canRevoke && (
        <Button
          variant="outline"
          size="sm"
          disabled={revoke.isPending}
          onClick={async () => {
            if (
              await confirm({
                title: `Sign out ${s.name}?`,
                description: s.current
                  ? "This is the device you're using now; you'll be logged out."
                  : "That device will have to log in again.",
                confirmText: "Sign out",
                destructive: true,
              })
            )
              revoke.mutate(s.id);
          }}
        >
          <LogOut /> <span className="hidden sm:inline">Sign out</span>
        </Button>
      )}
    </li>
  );
}
