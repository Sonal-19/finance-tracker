import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ChevronRight, UserPlus } from "lucide-react";
import { useState } from "react";

import {
  ago,
  count,
  Pager,
  RequirePermission,
  RoleBadge,
  SearchBox,
  StatusBadge,
  useSearchText,
} from "@/components/admin/admin-common";
import { CreateUserSheet } from "@/components/admin/create-user-sheet";
import { SectionCard } from "@/components/app/section-card";
import { Avatar } from "@/components/app/user-menu";
import { PageHeader } from "@/components/common/page-header";
import { Segmented } from "@/components/common/segmented";
import {
  EmptyState,
  ErrorState,
  PageLoader,
  Spinner,
} from "@/components/common/states";
import { Button } from "@/components/ui/button";
import { useAdminCan, useAdminUsers, type UserFilter } from "@/hooks/use-admin";
import { formatDate } from "@/lib/format";

export const Route = createFileRoute("/_admin/admin/users/")({
  validateSearch: (s: Record<string, unknown>): { create?: boolean } =>
    s.create === true || s.create === "true" ? { create: true } : {},
  component: AdminUsersPage,
});

function AdminUsersPage() {
  return (
    <RequirePermission permission="users.view">
      <UserList />
    </RequirePermission>
  );
}

function UserList() {
  const { can } = useAdminCan();
  const { create } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const [page, setPage] = useState(1);
  const [filter, setFilter] = useState<UserFilter>("all");
  const search = useSearchText(() => setPage(1));
  const { data, isLoading, isFetching, error } = useAdminUsers(
    search.q,
    page,
    filter,
  );
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const setCreating = (open: boolean) =>
    navigate({ search: open ? { create: true } : {}, replace: true });

  return (
    <div className="space-y-5">
      <PageHeader
        title="Users"
        description="Open someone to see their devices, sign them out, suspend them or change their role."
        actions={
          can("users.create") && (
            <Button onClick={() => setCreating(true)}>
              <UserPlus /> Create user
            </Button>
          )
        }
      />
      <SectionCard className="overflow-hidden p-0 sm:p-0">
        <div className="flex flex-col gap-3 p-4 sm:p-5 lg:flex-row lg:items-center">
          <SearchBox
            className="flex-1"
            value={search.text}
            onChange={search.setText}
            placeholder="Search name, email or username"
          />
          <div className="flex items-center gap-2">
            {isFetching && !isLoading && <Spinner className="size-4" />}
            <Segmented
              value={filter}
              onChange={(f) => {
                setFilter(f);
                setPage(1);
              }}
              options={[
                { value: "all", label: "All" },
                { value: "admin", label: "Admins" },
                { value: "suspended", label: "Suspended" },
              ]}
            />
          </div>
        </div>
        {isLoading ? (
          <PageLoader />
        ) : !data ? (
          <div className="p-4">
            <ErrorState error={error} />
          </div>
        ) : !data.items.length ? (
          <EmptyState className="m-4" title="No users match" />
        ) : (
          <>
            <p className="border-t px-4 py-2 text-xs text-muted-foreground sm:px-5">
              {count(data.total)} {data.total === 1 ? "user" : "users"}
            </p>
            {/* Phones & tablets: one card per user */}
            <ul className="divide-y border-t lg:hidden">
              {data.items.map((u) => (
                <li key={u.id}>
                  <Link
                    to="/admin/users/$userId"
                    params={{ userId: String(u.id) }}
                    className="flex items-center gap-3 px-4 py-3 active:bg-muted"
                  >
                    <Avatar name={u.name} />
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-1.5 font-medium">
                        <span className="truncate">{u.name}</span>
                        <RoleBadge role={u.role} master={u.masterSince} />
                        <StatusBadge status={u.status} />
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        @{u.username} · {u.email}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {u.activeSessions
                          ? `${u.activeSessions} device${u.activeSessions > 1 ? "s" : ""} signed in`
                          : `last sign-in ${ago(u.lastLoginAt)}`}
                      </p>
                    </div>
                    <ChevronRight className="size-4 text-muted-foreground" />
                  </Link>
                </li>
              ))}
            </ul>
            {/* Desktop: table; Email and Joined get their own columns
                only where they fit (email sits under the name until then). */}
            <div className="hidden overflow-x-auto border-t lg:block">
              <table className="w-full text-sm">
                <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
                  <tr>
                    <th className="px-5 py-2.5 font-medium">User</th>
                    <th className="hidden px-3 py-2.5 font-medium xl:table-cell">
                      Email
                    </th>
                    <th className="px-3 py-2.5 font-medium">Role</th>
                    <th className="px-3 py-2.5 text-right font-medium">
                      Devices
                    </th>
                    <th className="px-3 py-2.5 text-right font-medium">
                      Entries
                    </th>
                    <th className="hidden px-3 py-2.5 font-medium xl:table-cell">
                      Joined
                    </th>
                    <th className="px-5 py-2.5 font-medium">Last sign-in</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {data.items.map((u) => (
                    <tr
                      key={u.id}
                      className="cursor-pointer hover:bg-muted/40"
                      onClick={() =>
                        navigate({
                          to: "/admin/users/$userId",
                          params: { userId: String(u.id) },
                        })
                      }
                    >
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-3">
                          <Avatar name={u.name} />
                          <div className="min-w-0">
                            <Link
                              to="/admin/users/$userId"
                              params={{ userId: String(u.id) }}
                              className="block max-w-48 truncate font-medium hover:underline"
                            >
                              {u.name}
                            </Link>
                            <p className="max-w-44 truncate text-xs text-muted-foreground">
                              @{u.username}
                              <span className="xl:hidden"> · {u.email}</span>
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="hidden max-w-56 truncate px-3 py-3 text-muted-foreground xl:table-cell">
                        {u.email}
                      </td>
                      <td className="px-3 py-3">
                        <span className="inline-flex gap-1 whitespace-nowrap">
                          <RoleBadge
                            role={u.role}
                            master={u.masterSince}
                            always
                          />
                          <StatusBadge status={u.status} />
                        </span>
                      </td>
                      <td className="tabular px-3 py-3 text-right">
                        {count(u.activeSessions)}
                      </td>
                      <td className="tabular px-3 py-3 text-right">
                        {count(u.transactions)}
                      </td>
                      <td className="tabular hidden px-3 py-3 whitespace-nowrap xl:table-cell">
                        {formatDate(u.createdAt)}
                      </td>
                      <td className="px-5 py-3 whitespace-nowrap text-muted-foreground">
                        {ago(u.lastLoginAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pager page={page} pages={pages} onPage={setPage} />
          </>
        )}
      </SectionCard>
      <CreateUserSheet
        open={!!create && can("users.create")}
        onClose={() => setCreating(false)}
      />
    </div>
  );
}
