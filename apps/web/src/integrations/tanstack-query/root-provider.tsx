import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";

import { queryPersister } from "@/lib/offline/idb";

const DAY = 24 * 60 * 60_000;

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
      refetchOnWindowFocus: false,
      // The sync engine refetches after pushing, so fresh server data never briefly hides pending changes.
      refetchOnReconnect: false,
      gcTime: 7 * DAY,
    },
    mutations: { networkMode: "always" },
  },
});

export function getContext() {
  return { queryClient };
}

export function Provider({
  children,
  queryClient,
  onRestored,
}: {
  children: React.ReactNode;
  queryClient: QueryClient;
  onRestored?: () => void;
}) {
  return (
    <PersistQueryClientProvider
      client={queryClient}
      onSuccess={onRestored}
      persistOptions={{
        persister: queryPersister,
        maxAge: 7 * DAY,
        // A new build may change response shapes: start from a clean cache.
        buster: __APP_VERSION__,
        dehydrateOptions: {
          shouldDehydrateQuery: (q) =>
            q.state.status === "success" &&
            !["fx", "attachments"].includes(String(q.queryKey[0])),
        },
      }}
    >
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </PersistQueryClientProvider>
  );
}
