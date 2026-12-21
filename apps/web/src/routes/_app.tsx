import { createFileRoute, Navigate, Outlet } from "@tanstack/react-router";

import { AppShell } from "@/components/app/app-shell";
import { OwlLoader } from "@/components/common/states";
import { useAuth } from "@/hooks/use-auth";

export const Route = createFileRoute("/_app")({
  component: AppLayout,
});

function AppLayout() {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="grid min-h-dvh place-items-center">
        <OwlLoader className="size-20" />
      </div>
    );
  }
  if (!user) return <Navigate to="/" replace />;

  return (
    <AppShell user={user}>
      <Outlet />
    </AppShell>
  );
}
