import { Lock } from "lucide-react";
import type * as React from "react";

import { EmptyState } from "@/components/common/states";
import { type AdminPermission, useAdminCan } from "@/hooks/use-admin";

export const PERMISSION_INFO: {
  key: AdminPermission;
  label: string;
  hint: string;
}[] = [
  {
    key: "users.view",
    label: "View users",
    hint: "The user list and each user's profile and counts.",
  },
  {
    key: "users.create",
    label: "Create users",
    hint: "Add new user accounts (not admins).",
  },
  {
    key: "users.edit",
    label: "Edit users",
    hint: "Change a user's name, email and username.",
  },
  {
    key: "users.delete",
    label: "Delete users",
    hint: "Delete an account and all its data.",
  },
  {
    key: "users.suspend",
    label: "Suspend users",
    hint: "Block and unblock sign-in.",
  },
  {
    key: "users.password",
    label: "Set passwords",
    hint: "Give a user a new password.",
  },
  {
    key: "sessions.view",
    label: "View sessions",
    hint: "See who is signed in, on which devices.",
  },
  {
    key: "sessions.revoke",
    label: "Sign out devices",
    hint: "Sign a user out of one device or all.",
  },
  {
    key: "activity.view",
    label: "View activity log",
    hint: "See what admins have done.",
  },
  {
    key: "system_config.edit",
    label: "System config",
    hint: "Sign-ups, passkeys, notice banner, theme and shortcut defaults.",
  },
];

export function RequirePermission({
  permission,
  children,
}: {
  permission: AdminPermission;
  children: React.ReactNode;
}) {
  const { can, loaded } = useAdminCan();
  if (!loaded) return null;
  if (!can(permission))
    return (
      <EmptyState icon={<Lock />} title="You don't have access to this">
        Ask the master admin to give you this permission.
      </EmptyState>
    );
  return <>{children}</>;
}
