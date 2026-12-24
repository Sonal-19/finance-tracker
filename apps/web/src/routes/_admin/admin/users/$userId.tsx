import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";

import { actionText } from "@/components/admin/admin-actions";
import {
  ago,
  count,
  formatBytes,
  RoleBadge,
  StatusBadge,
} from "@/components/admin/admin-common";
import { RequirePermission } from "@/components/admin/permissions";
import { PermissionsCard } from "@/components/admin/permissions-card";
import { SessionItem } from "@/components/admin/session-item";
import { UserActions } from "@/components/admin/user-actions";
import { SectionCard } from "@/components/app/section-card";
import { Avatar } from "@/components/app/user-menu";
import { ErrorState, PageLoader } from "@/components/common/states";
import {
  type AdminUserDetail,
  useAdminCan,
  useAdminUser,
} from "@/hooks/use-admin";
import { formatDate } from "@/lib/format";

export const Route = createFileRoute("/_admin/admin/users/$userId")({
  component: AdminUserPage,
});

function AdminUserPage() {
  const id = Number(Route.useParams().userId);
  return (
    <div className="space-y-5">
      <Link
        to="/admin/users"
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" /> All users
      </Link>
      <RequirePermission permission="users.view">
        <UserLoader id={id} />
      </RequirePermission>
    </div>
  );
}

function UserLoader({ id }: { id: number }) {
  const { data, isLoading, error } = useAdminUser(id);
  if (isLoading) return <PageLoader />;
  if (!data) return <ErrorState error={error} />;
  return <UserDetail u={data} />;
}

function UserDetail({ u }: { u: AdminUserDetail }) {
  const { master, can } = useAdminCan();
  const suspended = u.status === "suspended";

  const stats: [string, string][] = [
    ["Transactions", count(u.counts.transactions)],
    ["Splits", count(u.counts.splits)],
    ["Payment methods", count(u.counts.accounts)],
    ["Books", count(u.counts.books)],
    ["People", count(u.counts.people)],
    ["Passkeys", count(u.counts.passkeys)],
    ["Files", count(u.counts.attachments)],
    ["Storage used", formatBytes(u.counts.storageBytes)],
  ];

  return (
    <>
      <section className="flex flex-col gap-4 rounded-2xl border bg-card p-4 sm:flex-row sm:items-center sm:p-5">
        <Avatar name={u.name} className="size-14 text-lg" />
        <div className="min-w-0 flex-1">
          <h1 className="flex flex-wrap items-center gap-2 text-xl font-bold tracking-tight sm:text-2xl">
            <span className="truncate">{u.name}</span>
            <RoleBadge role={u.role} master={u.masterSince} always />
            <StatusBadge status={u.status} />
          </h1>
          <p className="truncate text-sm text-muted-foreground">
            @{u.username} · {u.email}
          </p>
          <p className="text-xs text-muted-foreground">
            Joined {formatDate(u.createdAt)}
            {suspended && u.suspendedAt
              ? ` · suspended ${ago(u.suspendedAt)}`
              : ""}
          </p>
        </div>
      </section>

      <UserActions u={u} />

      {u.role === "admin" && (
        <PermissionsCard key={u.permissions.join()} u={u} editable={master} />
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map(([label, value]) => (
          <div key={label} className="rounded-2xl border bg-card p-3 sm:p-4">
            <p className="truncate text-xs font-medium text-muted-foreground sm:text-sm">
              {label}
            </p>
            <p className="tabular mt-1 text-lg font-bold">{value}</p>
          </div>
        ))}
      </div>

      {can("sessions.view") && (
        <>
          <SectionCard
            className="overflow-hidden p-0 sm:p-0"
            title={
              <span className="block px-4 pt-4 sm:px-5 sm:pt-5">
                Signed-in devices
              </span>
            }
            action={
              <span className="px-4 pt-4 text-sm text-muted-foreground sm:px-5 sm:pt-5">
                {count(u.sessions.length)}
              </span>
            }
          >
            {!u.sessions.length ? (
              <p className="border-t px-4 py-4 text-sm text-muted-foreground sm:px-5">
                Not signed in anywhere.
              </p>
            ) : (
              <ul className="divide-y border-t">
                {u.sessions.map((s) => (
                  <SessionItem
                    key={s.id}
                    session={s}
                    canRevoke={u.canManage && can("sessions.revoke")}
                  />
                ))}
              </ul>
            )}
          </SectionCard>
          <SectionCard
            className="overflow-hidden p-0 sm:p-0"
            title={
              <span className="block px-4 pt-4 sm:px-5 sm:pt-5">
                Earlier sign-ins
              </span>
            }
          >
            {!u.pastSessions.length ? (
              <p className="border-t px-4 py-4 text-sm text-muted-foreground sm:px-5">
                None yet.
              </p>
            ) : (
              <ul className="divide-y border-t">
                {u.pastSessions.map((s) => (
                  <SessionItem key={s.id} session={s} ended />
                ))}
              </ul>
            )}
          </SectionCard>
        </>
      )}

      {can("activity.view") && (
        <SectionCard title="Admin history">
          {!u.actions.length ? (
            <p className="text-sm text-muted-foreground">
              No admin has changed this account.
            </p>
          ) : (
            <ul className="space-y-3 text-sm">
              {u.actions.map((a) => (
                <li key={a.id}>
                  <p>
                    <span className="font-medium">
                      {a.adminName ?? "A deleted admin"}
                    </span>{" "}
                    {actionText(a)}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {ago(a.createdAt)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      )}
    </>
  );
}
