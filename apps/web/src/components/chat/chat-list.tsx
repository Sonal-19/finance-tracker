import { Link, useNavigate } from "@tanstack/react-router";
import { format, isToday, isYesterday } from "date-fns";
import {
  CheckCheck,
  MessagesSquare,
  Receipt,
  Search,
  User,
  Users,
} from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { ActionRow, type RowAction } from "@/components/common/action-row";
import { CategoryIcon } from "@/components/common/category-icon";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState, PageLoader } from "@/components/common/states";
import { PersonFace } from "@/components/split/person-face";
import { PersonAvatar } from "@/components/split/split-common";
import { Input } from "@/components/ui/input";
import { usePeople, useSplitGroups } from "@/hooks/use-splits";
import {
  type ChatRoomItem,
  ensurePerson,
  markRead,
  useChatRooms,
} from "@/lib/chat/chat-api";
import { useChatLive, useChatSocket } from "@/lib/chat/chat-sync";
import { cn } from "@/lib/utils";
import { useSplitSheet } from "@/stores/split-sheet-store";

import { OnlineDot } from "./presence";
import { TypingLine } from "./typing";

const when = (d: string | Date) => {
  const x = new Date(d);
  if (isToday(x)) return format(x, "h:mm a");
  if (isYesterday(x)) return "Yesterday";
  return format(x, "d MMM");
};

/** Every chat: direct ones with tagged people and one per group, newest
 * first, plus people and groups you haven't chatted with yet. */
export function ChatList() {
  useChatSocket();
  const { data: rooms, isLoading } = useChatRooms();
  const { data: people = [] } = usePeople();
  const { data: groups = [] } = useSplitGroups();
  const typing = useChatLive((s) => s.typing);
  const [q, setQ] = useState("");
  const navigate = useNavigate();
  const openSplit = useSplitSheet((s) => s.openNew);

  /** My person for a direct chat's other user (made on the server if I
   * never added them). */
  const withPerson = async (r: ChatRoomItem, fn: (id: number) => void) => {
    const known = people.find(
      (p) => p.linkedUserId && p.linkedUserId === r.userId,
    )?.id;
    try {
      fn(known ?? (await ensurePerson(r.key)));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't open them");
    }
  };
  const groupId = (r: ChatRoomItem) => Number(r.key.slice(1));
  const actionsFor = (r: ChatRoomItem): RowAction[] => [
    ...(r.unread > 0 && r.last
      ? [
          {
            label: "Read",
            icon: CheckCheck,
            tone: "primary",
            swipe: true,
            onSelect: () => r.last && markRead(r.key, r.last.id),
          } satisfies RowAction,
        ]
      : []),
    {
      label: "Add bill",
      icon: Receipt,
      swipe: true,
      onSelect: () => {
        if (r.kind === "group") openSplit({ groupId: groupId(r) });
        else void withPerson(r, (personId) => openSplit({ personId }));
      },
    },
    r.kind === "group"
      ? {
          label: "Group",
          icon: Users,
          onSelect: () =>
            navigate({
              to: "/split/groups/$groupId",
              params: { groupId: String(groupId(r)) },
            }),
        }
      : {
          label: "Balance & bills",
          icon: User,
          onSelect: () =>
            void withPerson(r, (id) =>
              navigate({
                to: "/split/people/$personId",
                params: { personId: String(id) },
              }),
            ),
        },
  ];

  const needle = q.trim().toLowerCase();
  const list = useMemo(
    () =>
      (rooms ?? []).filter(
        (r) =>
          !needle ||
          r.title.toLowerCase().includes(needle) ||
          r.username?.includes(needle),
      ),
    [rooms, needle],
  );
  const have = new Set((rooms ?? []).map((r) => r.key));
  const startable = [
    ...people
      .filter((p) => p.linkedUserId && !have.has(`u${p.linkedUserId}`))
      .map((p) => ({
        key: `u${p.linkedUserId}`,
        title: p.name,
        sub: p.username ? `@${p.username}` : "",
        id: p.id,
        group: null as null | { icon: string; color: string },
      })),
    ...groups
      .filter((g) => !have.has(`g${g.id}`))
      .map((g) => ({
        key: `g${g.id}`,
        title: g.name,
        sub: "Group",
        id: g.id,
        group: { icon: g.icon, color: g.color },
      })),
  ].filter((s) => !needle || s.title.toLowerCase().includes(needle));

  if (isLoading && !rooms) return <PageLoader />;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Chats"
        description="Talk, share bills and settle up with the people you split with."
      />
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          className="pl-9"
          placeholder="Search chats"
          aria-label="Search chats"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>

      {list.length === 0 && startable.length === 0 ? (
        <EmptyState icon={<MessagesSquare />} title="No chats yet">
          Tag a friend by their @username on Split & share; your chat with them
          starts here.
        </EmptyState>
      ) : (
        <ul className="divide-y overflow-hidden rounded-3xl border bg-card">
          {list.map((r) => {
            const who = typing[r.key];
            const typers = who
              ? Object.values(who).map((t) => t.name.split(" ")[0] || "")
              : [];
            const isTyping = typers.length > 0;
            return (
              <li key={r.key}>
                <ActionRow
                  title={r.title}
                  description={
                    r.unread
                      ? `${r.unread} unread`
                      : r.kind === "group"
                        ? "Group"
                        : r.username
                          ? `@${r.username}`
                          : undefined
                  }
                  actions={actionsFor(r)}
                >
                  <Link
                    to="/chat/$key"
                    params={{ key: r.key }}
                    className="flex items-center gap-3 bg-card px-4 py-3 transition-colors hover:bg-muted/50"
                  >
                    {r.kind === "group" ? (
                      <CategoryIcon
                        icon={r.icon ?? "users"}
                        color={r.color ?? "#0d9488"}
                        className="size-11"
                      />
                    ) : (
                      <OnlineDot online={r.online}>
                        <PersonAvatar
                          name={r.title}
                          id={r.userId}
                          face={r.avatar}
                          userId={r.userId}
                          className="size-11"
                        />
                      </OnlineDot>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline gap-2">
                        <p
                          className={cn(
                            "min-w-0 flex-1 truncate",
                            r.unread ? "font-semibold" : "font-medium",
                          )}
                        >
                          {r.title}
                        </p>
                        <span
                          className={cn(
                            "shrink-0 text-[11px]",
                            r.unread ? "text-primary" : "text-muted-foreground",
                          )}
                        >
                          {when(r.lastMessageAt)}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <p
                          className={cn(
                            "min-w-0 flex-1 truncate text-sm",
                            isTyping
                              ? "text-primary"
                              : r.unread
                                ? "text-foreground"
                                : "text-muted-foreground",
                          )}
                        >
                          {isTyping ? (
                            <TypingLine
                              names={r.kind === "group" ? typers : null}
                              className="align-middle"
                            />
                          ) : r.last ? (
                            `${r.last.mine && r.last.kind === "text" ? "You: " : r.kind === "group" && r.last.kind === "text" && r.last.senderName ? `${r.last.senderName.split(" ")[0]}: ` : ""}${r.last.text}`
                          ) : (
                            "Say hello"
                          )}
                        </p>
                        {r.unread > 0 && (
                          <span className="grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-primary px-1.5 text-[11px] font-semibold text-primary-foreground">
                            {r.unread > 99 ? "99+" : r.unread}
                          </span>
                        )}
                      </div>
                    </div>
                  </Link>
                </ActionRow>
              </li>
            );
          })}
        </ul>
      )}

      {startable.length > 0 && (
        <section className="space-y-2">
          <h2 className="px-1 text-sm font-medium text-muted-foreground">
            Start a chat
          </h2>
          <ul className="flex gap-3 overflow-x-auto pb-1 no-scrollbar">
            {startable.map((s) => (
              <li key={s.key}>
                <Link
                  to="/chat/$key"
                  params={{ key: s.key }}
                  className="flex w-20 flex-col items-center gap-1.5 rounded-2xl p-2 text-center hover:bg-muted/50"
                >
                  {s.group ? (
                    <CategoryIcon
                      icon={s.group.icon}
                      color={s.group.color}
                      className="size-12"
                    />
                  ) : (
                    <PersonFace
                      name={s.title}
                      personId={s.id}
                      className="size-12"
                    />
                  )}
                  <span className="w-full truncate text-xs">{s.title}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
