import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { useState } from "react";

import { PageHeader } from "@/components/common/page-header";
import { Segmented } from "@/components/common/segmented";
import { Inbox } from "@/components/reminders/inbox";
import { MyReminders, Upcoming } from "@/components/reminders/my-reminders";
import { PushCard, PushPrompt } from "@/components/reminders/push-prompt";
import { ReminderSheet } from "@/components/reminders/reminder-sheet";
import { Button } from "@/components/ui/button";
import { type Reminder, useNotifications } from "@/hooks/use-reminders";

const TABS = ["inbox", "mine", "settings"] as const;

type Tab = (typeof TABS)[number];

export const Route = createFileRoute("/_app/reminders")({
  validateSearch: (s: Record<string, unknown>): { tab?: Tab } =>
    TABS.includes(s.tab as Tab) && s.tab !== "inbox"
      ? { tab: s.tab as Tab }
      : {},
  component: RemindersPage,
});

function RemindersPage() {
  const tab = Route.useSearch().tab ?? "inbox";
  const navigate = useNavigate({ from: Route.fullPath });
  const [editing, setEditing] = useState<Reminder | "new" | null>(null);
  const unread = useNotifications().data?.unread ?? 0;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Reminders"
        description="Notifications before recurring entries post, and reminders you set yourself."
        actions={
          <Button onClick={() => setEditing("new")}>
            <Plus /> New reminder
          </Button>
        }
      />
      <Segmented
        className="w-full sm:w-auto"
        value={tab}
        onChange={(t) =>
          navigate({ search: t === "inbox" ? {} : { tab: t }, replace: true })
        }
        options={[
          {
            value: "inbox",
            label: unread ? `Notifications (${unread})` : "Notifications",
          },
          { value: "mine", label: "My reminders" },
          { value: "settings", label: "Upcoming & settings" },
        ]}
      />
      {tab === "inbox" && (
        <>
          <PushPrompt />
          <Inbox />
        </>
      )}
      {tab === "mine" && <MyReminders onEdit={setEditing} />}
      {tab === "settings" && (
        <>
          <PushCard />
          <Upcoming />
        </>
      )}
      <ReminderSheet value={editing} onClose={() => setEditing(null)} />
    </div>
  );
}
