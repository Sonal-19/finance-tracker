import { useNavigate } from "@tanstack/react-router";
import { formatDistanceToNow } from "date-fns";
import {
  Bell,
  BellRing,
  Bot,
  CheckCheck,
  ExternalLink,
  HandCoins,
  Mail,
  MailOpen,
  Repeat,
  Send,
  Trash2,
  Users,
} from "lucide-react";

import { SectionCard } from "@/components/app/section-card";
import { ActionRow, type RowAction } from "@/components/common/action-row";
import { confirm } from "@/components/common/confirm-dialog";
import { EmptyState, PageLoader } from "@/components/common/states";
import { Button } from "@/components/ui/button";
import {
  type AppNotification,
  useClearNotifications,
  useDismissNotification,
  useMarkRead,
  useNotifications,
  useSetNotificationRead,
} from "@/hooks/use-reminders";
import { cn } from "@/lib/utils";

export function Inbox() {
  const { data, isLoading } = useNotifications();
  const markRead = useMarkRead();
  const clear = useClearNotifications();
  const navigate = useNavigate();
  const items = data?.items ?? [];

  if (isLoading && !data) return <PageLoader />;
  if (!items.length)
    return (
      <EmptyState icon={<Bell className="size-8" />} title="No notifications">
        Reminders show up here, and on this device if notifications are on.
      </EmptyState>
    );
  return (
    <SectionCard
      className="overflow-hidden p-0 sm:p-0"
      title={
        <span className="block px-4 pt-4 sm:px-5 sm:pt-5">
          {data?.unread ? `${data.unread} unread` : "All caught up"}
        </span>
      }
      action={
        <div className="flex gap-1 px-4 pt-4 sm:px-5 sm:pt-5">
          {!!data?.unread && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => markRead.mutate(undefined)}
            >
              <CheckCheck /> Mark all read
            </Button>
          )}
          <Button
            variant="ghost"
            size="sm"
            onClick={async () => {
              if (
                await confirm({
                  title: "Clear all notifications?",
                  confirmText: "Clear",
                  destructive: true,
                })
              )
                clear.mutate();
            }}
          >
            <Trash2 /> Clear
          </Button>
        </div>
      }
    >
      <ul className="divide-y border-t">
        {items.map((n) => (
          <NotificationRow
            key={n.id}
            n={n}
            onOpen={() => {
              if (!n.readAt) markRead.mutate([n.id]);
              navigate({ to: n.url });
            }}
          />
        ))}
      </ul>
    </SectionCard>
  );
}

function NotificationRow({
  n,
  onOpen,
}: {
  n: AppNotification;
  onOpen: () => void;
}) {
  const Icon =
    n.kind === "recurring"
      ? Repeat
      : n.kind === "test"
        ? Send
        : n.kind === "payment"
          ? HandCoins
          : n.kind === "shared"
            ? Users
            : n.kind === "agent"
              ? Bot
              : BellRing;
  const setRead = useSetNotificationRead();
  const dismiss = useDismissNotification();
  const actions: RowAction[] = [
    { label: "Open", icon: ExternalLink, onSelect: onOpen },
    n.readAt
      ? {
          label: "Unread",
          icon: Mail,
          tone: "primary",
          swipe: true,
          onSelect: () => setRead.mutate({ id: n.id, read: false }),
        }
      : {
          label: "Read",
          icon: MailOpen,
          tone: "primary",
          swipe: true,
          onSelect: () => setRead.mutate({ id: n.id, read: true }),
        },
    {
      label: "Remove",
      icon: Trash2,
      tone: "destructive",
      swipe: true,
      onSelect: () => dismiss.mutate(n.id),
    },
  ];
  return (
    <li>
      <ActionRow title={n.title} description={n.body} actions={actions}>
        <button
          type="button"
          onClick={onOpen}
          className={cn(
            "flex w-full items-start gap-3 bg-card px-4 py-3 text-left hover:bg-muted/40 sm:px-5",
            !n.readAt && "bg-accent/40",
          )}
        >
          <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl bg-accent text-accent-foreground">
            <Icon className="size-4.5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-2">
              <span className="truncate font-medium">{n.title}</span>
              {!n.readAt && (
                <span
                  className="size-2 shrink-0 rounded-full bg-primary"
                  aria-label="Unread"
                />
              )}
            </span>
            <span className="line-clamp-2 text-sm text-muted-foreground">
              {n.body}
            </span>
            <span className="text-xs text-muted-foreground">
              {formatDistanceToNow(new Date(n.createdAt), { addSuffix: true })}
            </span>
          </span>
        </button>
      </ActionRow>
    </li>
  );
}
