import { createFileRoute, Link } from "@tanstack/react-router";
import { UserPlus } from "lucide-react";

import { ActionLine, UserLink } from "@/components/admin/admin-actions";
import { ago } from "@/components/admin/admin-common";
import { Overview } from "@/components/admin/overview";
import { SessionItem } from "@/components/admin/session-item";
import { SectionCard } from "@/components/app/section-card";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState, ErrorState, PageLoader } from "@/components/common/states";
import { Button } from "@/components/ui/button";
import {
  useAdminActivity,
  useAdminCan,
  useAdminOverview,
  useAdminSessions,
} from "@/hooks/use-admin";

export const Route = createFileRoute("/_admin/admin/")({
  component: AdminOverviewPage,
});

function AdminOverviewPage() {
  const overview = useAdminOverview();
  const { can } = useAdminCan();
  return (
    <div className="space-y-5">
      <PageHeader
        title="Admin overview"
        description="Everyone using the app, at a glance. Counts only, never anyone's amounts."
        actions={
          can("users.create") &&
          can("users.view") && (
            <Button asChild>
              <Link to="/admin/users" search={{ create: true }}>
                <UserPlus /> Create user
              </Link>
            </Button>
          )
        }
      />
      {overview.isLoading ? (
        <PageLoader />
      ) : !overview.data ? (
        <ErrorState error={overview.error} />
      ) : (
        <Overview data={overview.data} />
      )}
      <div className="grid gap-5 lg:grid-cols-2 lg:items-start">
        {can("sessions.view") && <RecentSessions />}
        {can("activity.view") && <RecentActivity />}
      </div>
    </div>
  );
}

function RecentSessions() {
  const { data, isLoading, error } = useAdminSessions("", 1);
  return (
    <SectionCard
      className="overflow-hidden p-0 sm:p-0"
      title={
        <span className="block px-4 pt-4 sm:px-5 sm:pt-5">Recently active</span>
      }
      action={
        <Link
          to="/admin/sessions"
          className="px-4 pt-4 text-sm font-medium text-primary hover:underline sm:px-5 sm:pt-5"
        >
          All sessions
        </Link>
      }
    >
      {isLoading ? (
        <PageLoader />
      ) : !data ? (
        <div className="p-4">
          <ErrorState error={error} />
        </div>
      ) : !data.items.length ? (
        <EmptyState className="m-4" title="Nobody is signed in" />
      ) : (
        <ul className="divide-y border-t">
          {data.items.slice(0, 6).map((s) => (
            <SessionItem
              key={s.id}
              session={s}
              owner={
                <p className="truncate text-xs">
                  <UserLink
                    id={s.user.id}
                    name={s.user.name}
                    username={s.user.username}
                  />
                </p>
              }
            />
          ))}
        </ul>
      )}
    </SectionCard>
  );
}

function RecentActivity() {
  const { data, isLoading, error } = useAdminActivity(1);
  return (
    <SectionCard
      title="Admin activity"
      action={
        <Link
          to="/admin/activity"
          className="text-sm font-medium text-primary hover:underline"
        >
          Full log
        </Link>
      }
    >
      {isLoading ? (
        <PageLoader />
      ) : !data ? (
        <ErrorState error={error} />
      ) : !data.items.length ? (
        <p className="text-sm text-muted-foreground">
          Nothing yet. Sign-outs, suspensions and role changes show up here.
        </p>
      ) : (
        <ul className="space-y-3 text-sm">
          {data.items.slice(0, 6).map((a) => (
            <li key={a.id}>
              <ActionLine a={a} />
              <p className="text-xs text-muted-foreground">
                {ago(a.createdAt)}
              </p>
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  );
}
