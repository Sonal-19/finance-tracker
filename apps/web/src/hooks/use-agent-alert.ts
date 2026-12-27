import { useLocation, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { toast } from "sonner";

import type { AppNotification } from "./use-reminders";

const FRESH_MS = 15 * 60_000;
const shown = new Set<number>();

export function useAgentAlert(items: AppNotification[] | undefined) {
  const navigate = useNavigate();
  const here = useLocation({ select: (l) => l.pathname === "/agents" });
  useEffect(() => {
    for (const n of items ?? []) {
      if (n.kind !== "agent") continue;
      if (here || n.readAt) {
        shown.add(n.id);
        toast.dismiss(`agent-${n.id}`);
        continue;
      }
      const age = Date.now() - new Date(n.createdAt).getTime();
      if (shown.has(n.id) || age > FRESH_MS) continue;
      shown.add(n.id);
      toast(n.title, {
        id: `agent-${n.id}`,
        description: n.body,
        duration: 30_000,
        action: {
          label: "Review",
          onClick: () => void navigate({ to: "/agents" }),
        },
      });
    }
  }, [items, here, navigate]);
}
