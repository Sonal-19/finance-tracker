import {
  Ban,
  Crown,
  KeyRound,
  LogOut,
  Pencil,
  ShieldCheck,
  ShieldOff,
  Trash2,
  UserCheck,
} from "lucide-react";
import { useState } from "react";

import { SectionCard } from "@/components/app/section-card";
import { confirm } from "@/components/common/confirm-dialog";
import { Button } from "@/components/ui/button";
import {
  type AdminPermission,
  type AdminUserDetail,
  useAdminCan,
  useRevokeAllSessions,
  useSetUserRole,
  useSetUserStatus,
  useTransferMaster,
} from "@/hooks/use-admin";
import { useAuth } from "@/hooks/use-auth";

import {
  DeleteUserSheet,
  EditUserSheet,
  SetPasswordSheet,
} from "./user-sheets";

/** What an admin may do to this account: sign out, edit, role, master,
 * password, suspend, delete. Each button shows only when allowed. */
export function UserActions({ u }: { u: AdminUserDetail }) {
  const { user: me } = useAuth();
  const { master, can } = useAdminCan();
  const self = me?.id === u.id;
  const isMasterTarget = !!u.masterSince;
  const suspended = u.status === "suspended";
  const [sheet, setSheet] = useState<"password" | "edit" | "delete" | null>(
    null,
  );
  const revokeAll = useRevokeAllSessions();
  const setRole = useSetUserRole();
  const setStatus = useSetUserStatus();
  const transfer = useTransferMaster();
  // `canManage`: the API's answer to "may I touch this account at all"
  // (the master is untouchable, and only the master manages admins).
  const manage = (p: AdminPermission) => u.canManage && can(p);

  const show = {
    signOut: manage("sessions.revoke") && u.sessions.length > 0,
    edit: manage("users.edit"),
    role: master && !self && !isMasterTarget,
    makeMaster: master && !self && u.role === "admin" && !suspended,
    password: manage("users.password") && !self,
    suspend: manage("users.suspend") && !self,
    remove: manage("users.delete") && !self,
  };
  const anyAction = Object.values(show).some(Boolean);

  return (
    <>
      <SectionCard title="Admin actions">
        {!anyAction ? (
          <p className="text-sm text-muted-foreground">
            {isMasterTarget && !self
              ? "This is the master admin's account; only they can change it."
              : !u.canManage
                ? "Only the master admin can manage other admins."
                : "You can view this account but not change it. Ask the master admin for more permissions."}
          </p>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {show.signOut && (
              <Button
                variant="outline"
                disabled={revokeAll.isPending}
                onClick={async () => {
                  if (
                    await confirm({
                      title: self
                        ? "Sign out your other devices?"
                        : `Sign @${u.username} out of every device?`,
                      description: self
                        ? "This device stays signed in."
                        : `${u.sessions.length} device${u.sessions.length > 1 ? "s" : ""} will have to log in again.`,
                      confirmText: "Sign out",
                      destructive: true,
                    })
                  )
                    revokeAll.mutate(u.id);
                }}
              >
                <LogOut />{" "}
                {self ? "Sign out other devices" : "Sign out everywhere"}
              </Button>
            )}
            {show.edit && (
              <Button variant="outline" onClick={() => setSheet("edit")}>
                <Pencil /> Edit profile
              </Button>
            )}
            {show.role && (
              <Button
                variant="outline"
                disabled={setRole.isPending}
                onClick={async () => {
                  const role = u.role === "admin" ? "user" : "admin";
                  if (
                    await confirm({
                      title:
                        role === "admin"
                          ? `Make @${u.username} an admin?`
                          : `Make @${u.username} a regular user?`,
                      description:
                        role === "admin"
                          ? "They start with no permissions: only the overview. Turn on what they may do under Permissions."
                          : "They lose the admin console and every permission. Their own data is kept.",
                      confirmText:
                        role === "admin" ? "Make admin" : "Make user",
                      destructive: role === "user",
                    })
                  )
                    setRole.mutate({ id: u.id, role });
                }}
              >
                {u.role === "admin" ? <ShieldOff /> : <ShieldCheck />}
                {u.role === "admin" ? "Make user" : "Make admin"}
              </Button>
            )}
            {show.makeMaster && (
              <Button
                variant="outline"
                disabled={transfer.isPending}
                onClick={async () => {
                  if (
                    await confirm({
                      title: `Make @${u.username} the master admin?`,
                      description:
                        "There's only one master. You become a regular admin with no permissions, and only they can give them back.",
                      confirmText: "Hand over master",
                      destructive: true,
                    })
                  )
                    transfer.mutate(u.id);
                }}
              >
                <Crown /> Make master admin
              </Button>
            )}
            {show.password && (
              <Button variant="outline" onClick={() => setSheet("password")}>
                <KeyRound /> Set new password
              </Button>
            )}
            {show.suspend && (
              <Button
                variant={suspended ? "default" : "outline"}
                disabled={setStatus.isPending}
                onClick={async () => {
                  if (
                    await confirm(
                      suspended
                        ? {
                            title: `Reactivate @${u.username}?`,
                            description: "They can sign in again.",
                            confirmText: "Reactivate",
                          }
                        : {
                            title: `Suspend @${u.username}?`,
                            description:
                              "They're signed out of every device and can't sign in until reactivated. Their data is kept.",
                            confirmText: "Suspend",
                            destructive: true,
                          },
                    )
                  )
                    setStatus.mutate({
                      id: u.id,
                      status: suspended ? "active" : "suspended",
                    });
                }}
              >
                {suspended ? <UserCheck /> : <Ban />}
                {suspended ? "Reactivate" : "Suspend"}
              </Button>
            )}
            {show.remove && (
              <Button variant="destructive" onClick={() => setSheet("delete")}>
                <Trash2 /> Delete account
              </Button>
            )}
          </div>
        )}
      </SectionCard>
      <SetPasswordSheet
        user={u}
        open={sheet === "password"}
        onClose={() => setSheet(null)}
      />
      <EditUserSheet
        user={u}
        open={sheet === "edit"}
        onClose={() => setSheet(null)}
      />
      <DeleteUserSheet
        user={u}
        open={sheet === "delete"}
        onClose={() => setSheet(null)}
      />
    </>
  );
}
