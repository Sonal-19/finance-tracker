import { Link } from "@tanstack/react-router";
import { Bell } from "lucide-react";
import * as React from "react";

import { Button } from "@/components/ui/button";
import { useAgentAlert } from "@/hooks/use-agent-alert";
import { useNotifications } from "@/hooks/use-reminders";

export function NotificationBell() {
  const inbox = useNotifications().data;
  const unread = inbox?.unread ?? 0;
  useAgentAlert(inbox?.items);
  return (
    <Button variant="ghost" size="icon" className="relative" asChild>
      <Link
        to="/reminders"
        aria-label={
          unread ? `Notifications, ${unread} unread` : "Notifications"
        }
        title="Notifications"
      >
        <Bell />
        {unread > 0 && (
          <span className="absolute top-1 right-1 grid min-w-4 place-items-center rounded-full bg-expense px-1 text-[10px] leading-4 font-bold text-white">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </Link>
    </Button>
  );
}
