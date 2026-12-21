import { lazy, type ReactNode, Suspense, useEffect } from "react";

import { Logo } from "@/components/common/logo";
import { EmptyState, PageLoader } from "@/components/common/states";

// The form (react-form + zod) loads only when the link is locked.
const UnlockForm = lazy(() =>
  import("./unlock-form").then((m) => ({ default: m.UnlockForm })),
);

/**
 * The frame of a page opened by a share link (`/s/$token`, `/p/$token`):
 * logo, loading and "not available" states, the password step while
 * locked, else `children(data)`. Kept out of search engines.
 */
export function PublicPage<T extends { locked: boolean; ownerName: string }>({
  query: { data, isLoading, error },
  onUnlock,
  children,
}: {
  query: { data: T | undefined; isLoading: boolean; error: Error | null };
  onUnlock: (password: string) => Promise<unknown>;
  children: (data: Extract<T, { locked: false }>) => ReactNode;
}) {
  // A private link: keep it out of search engines.
  useEffect(() => {
    const meta = document.createElement("meta");
    meta.name = "robots";
    meta.content = "noindex, nofollow";
    document.head.appendChild(meta);
    return () => meta.remove();
  }, []);

  return (
    <div className="pt-safe min-h-dvh bg-background">
      <div className="mx-auto w-full max-w-2xl space-y-5 px-4 py-6">
        <header className="flex justify-center print:hidden">
          <Logo />
        </header>
        {isLoading ? (
          <PageLoader />
        ) : error || !data ? (
          <EmptyState title="This link isn't available" className="mt-10">
            {error?.message ?? "It may have expired or been deleted."}
          </EmptyState>
        ) : data.locked ? (
          <Suspense fallback={<PageLoader />}>
            <UnlockForm ownerName={data.ownerName} onUnlock={onUnlock} />
          </Suspense>
        ) : (
          children(data as Extract<T, { locked: false }>)
        )}
      </div>
    </div>
  );
}
