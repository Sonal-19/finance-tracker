import { Link } from "@tanstack/react-router";
import type * as React from "react";

import type { AdminAction } from "@/hooks/use-admin";
import { cn } from "@/lib/utils";

const ACTION_TEXT: Record<AdminAction["action"], string> = {
  create_user: "created the account",
  revoke_session: "signed out a device",
  revoke_all_sessions: "signed out every device",
  change_role: "changed the role",
  suspend: "suspended the account",
  reactivate: "reactivated the account",
  reset_password: "set a new password",
  edit_user: "edited the profile",
  delete_user: "deleted the account",
  change_permissions: "changed admin permissions",
  transfer_master: "made them the master admin",
};

export function actionText(a: Pick<AdminAction, "action" | "details">) {
  const d = a.details ?? {};
  const extra =
    a.action === "change_role"
      ? `${d.from} → ${d.to}`
      : a.action === "revoke_session"
        ? d.device
        : a.action === "create_user"
          ? d.role
          : a.action === "edit_user"
            ? d.fields
            : a.action === "delete_user"
              ? `@${d.username}`
              : a.action === "change_permissions"
                ? [d.added && `+ ${d.added}`, d.removed && `− ${d.removed}`]
                    .filter(Boolean)
                    .join("; ")
                : null;
  return extra ? `${ACTION_TEXT[a.action]} (${extra})` : ACTION_TEXT[a.action];
}

export function UserLink({
  id,
  name,
  username,
  fallback = "a deleted user",
}: {
  id: number | null;
  name: string | null;
  username?: string | null;
  fallback?: string;
}) {
  if (id === null || !name)
    return <span className="text-muted-foreground">{fallback}</span>;
  return (
    <Link
      to="/admin/users/$userId"
      params={{ userId: String(id) }}
      className="font-medium hover:underline"
    >
      {username ? `@${username}` : name}
    </Link>
  );
}

export function ActionLine({
  a,
  className,
}: {
  a: AdminAction;
  className?: string;
}) {
  return (
    <p className={cn("min-w-0", className)}>
      <UserLink
        id={a.adminId}
        name={a.adminName}
        username={a.adminUsername}
        fallback="A deleted admin"
      />{" "}
      {actionText(a)}
      {a.action !== "delete_user" && (
        <>
          {" for "}
          <UserLink
            id={a.targetId}
            name={a.targetName}
            username={a.targetUsername}
          />
        </>
      )}
    </p>
  );
}
