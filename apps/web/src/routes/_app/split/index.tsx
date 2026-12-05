import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  ChevronRight,
  HandCoins,
  MessagesSquare,
  Pencil,
  Plus,
  Receipt,
  Share2,
  UserPlus,
  Users,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { ActionRow, type RowAction } from "@/components/common/action-row";
import { CategoryIcon } from "@/components/common/category-icon";
import { PageHeader } from "@/components/common/page-header";
import { Segmented } from "@/components/common/segmented";
import { EmptyState, PageLoader } from "@/components/common/states";
import { GroupSheet } from "@/components/split/group-sheet";
import {
  type EditablePerson,
  PersonSheet,
} from "@/components/split/person-sheet";
import {
  SettleSheet,
  type SettleTarget,
} from "@/components/split/settle-sheet";
import { SharedCategorySheet } from "@/components/split/shared-category-sheet";
import { BalanceLabel, PersonAvatar } from "@/components/split/split-common";
import { SplitRow } from "@/components/split/split-row";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/hooks/use-auth";
import {
  personShareUrl,
  useCachedPersonShares,
  usePrefetchPersonShares,
} from "@/hooks/use-person-shares";
import {
  type GroupInput,
  type SharedSplit,
  usePeople,
  useSetSharedAdded,
  useSharedSplits,
  useSplitGroups,
  useSplitSummary,
  useSplits,
} from "@/hooks/use-splits";
import { formatAmount } from "@/lib/format";
import {
  RELATIONS,
  type Relation,
  relationLabel,
  reminderText,
  sendReminder,
} from "@/lib/split";
import { cn } from "@/lib/utils";
import { useSplitSheet } from "@/stores/split-sheet-store";

type Tab = "people" | "groups" | "activity" | "shared";

export const Route = createFileRoute("/_app/split/")({
  validateSearch: (s: Record<string, unknown>): { tab?: Tab } => ({
    tab:
      s.tab === "groups" || s.tab === "activity" || s.tab === "shared"
        ? s.tab
        : undefined,
  }),
  component: SplitPage,
});

function SplitPage() {
  const { tab = "people" } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const summary = useSplitSummary();
  const openNew = useSplitSheet((s) => s.openNew);
  const [person, setPerson] = useState<EditablePerson | null>(null);
  const [group, setGroup] = useState<(GroupInput & { id?: number }) | null>(
    null,
  );

  const s = summary.data;
  return (
    <div className="space-y-5">
      <PageHeader
        title="Split & share"
        description="Share bills with friends, office colleagues and family, and get your money back."
        actions={
          <div className="flex gap-2">
            <Button variant="outline" asChild>
              <Link to="/chat">
                <MessagesSquare /> Chats
              </Link>
            </Button>
            <Button onClick={() => openNew()}>
              <Plus /> Split an expense
            </Button>
          </div>
        }
      />

      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <div className="rounded-2xl border bg-card p-3 sm:p-4">
          <p className="text-xs text-muted-foreground">You're owed</p>
          <p className="tabular mt-1 truncate text-lg font-bold text-income sm:text-2xl">
            {formatAmount(s?.owedToYou ?? 0)}
          </p>
        </div>
        <div className="rounded-2xl border bg-card p-3 sm:p-4">
          <p className="text-xs text-muted-foreground">You owe</p>
          <p className="tabular mt-1 truncate text-lg font-bold text-expense sm:text-2xl">
            {formatAmount(s?.youOwe ?? 0)}
          </p>
        </div>
        <div className="rounded-2xl border bg-card p-3 sm:p-4">
          <p className="text-xs text-muted-foreground">Net</p>
          <p className="tabular mt-1 truncate text-lg font-bold sm:text-2xl">
            {formatAmount(s?.net ?? 0)}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented
          value={tab}
          onChange={(t) =>
            navigate({
              search: { tab: t === "people" ? undefined : t },
              replace: true,
            })
          }
          options={[
            { value: "people", label: "People" },
            { value: "groups", label: "Groups" },
            { value: "activity", label: "Activity" },
            { value: "shared", label: "Shared with me" },
          ]}
        />
        {tab === "people" && (
          <Button
            variant="outline"
            onClick={() => setPerson({ name: "", relation: "friend" })}
          >
            <UserPlus /> Add person
          </Button>
        )}
        {tab === "groups" && (
          <Button
            variant="outline"
            onClick={() =>
              setGroup({
                name: "",
                icon: "users",
                color: "#0d9488",
                memberIds: [],
              })
            }
          >
            <Users /> New group
          </Button>
        )}
      </div>

      {tab === "people" && (
        <PeopleTab
          onAdd={() => setPerson({ name: "", relation: "friend" })}
          onEdit={setPerson}
        />
      )}
      {tab === "groups" && (
        <GroupsTab
          onAdd={() =>
            setGroup({
              name: "",
              icon: "users",
              color: "#0d9488",
              memberIds: [],
            })
          }
        />
      )}
      {tab === "activity" && <ActivityTab />}
      {tab === "shared" && <SharedTab />}

      <PersonSheet value={person} onClose={() => setPerson(null)} />
      <GroupSheet value={group} onClose={() => setGroup(null)} />
    </div>
  );
}

function PeopleTab({
  onAdd,
  onEdit,
}: {
  onAdd: () => void;
  onEdit: (p: EditablePerson) => void;
}) {
  const { data = [], isLoading } = usePeople();
  const [filter, setFilter] = useState<Relation | "all">("all");
  const [settle, setSettle] = useState<SettleTarget | null>(null);
  const navigate = useNavigate();
  const openSplit = useSplitSheet((s) => s.openNew);
  const { user } = useAuth();
  const prefetchLinks = usePrefetchPersonShares();
  const cachedLinks = useCachedPersonShares();
  type P = (typeof data)[number];

  const remind = async (p: P) => {
    const link = cachedLinks(p.id)?.find((l) => !l.expired);
    const text = reminderText(
      p.name,
      p.balance.net,
      user?.name ?? "",
      link && personShareUrl(link.token),
    );
    if ((await sendReminder(text, p.phone)) === "copied")
      toast.success("Reminder copied — paste it in any chat");
  };
  const actionsFor = (p: P): RowAction[] => {
    const net = p.balance.net;
    return [
      {
        label: "Settle",
        icon: HandCoins,
        tone: "primary",
        swipe: true,
        onSelect: () => setSettle({ personId: p.id, name: p.name, net }),
      },
      ...(net > 0.004
        ? [
            {
              label: "Remind",
              icon: Share2,
              swipe: true,
              onSelect: () => void remind(p),
            } satisfies RowAction,
          ]
        : []),
      {
        label: "Add bill",
        icon: Receipt,
        onSelect: () => openSplit({ personId: p.id }),
      },
      ...(p.linkedUserId
        ? [
            {
              label: "Chat",
              icon: MessagesSquare,
              onSelect: () =>
                navigate({
                  to: "/chat/$key",
                  params: { key: `u${p.linkedUserId}` },
                }),
            } satisfies RowAction,
          ]
        : []),
      {
        label: "Edit",
        icon: Pencil,
        onSelect: () =>
          onEdit({
            id: p.id,
            name: p.name,
            phone: p.phone,
            email: p.email,
            relation: p.relation,
          }),
      },
    ];
  };
  if (isLoading) return <PageLoader />;
  if (!data.length)
    return (
      <EmptyState icon={<Users className="size-8" />} title="No people yet">
        Add friends, office colleagues, cousins or anyone you share costs with.
        <Button className="mt-3" onClick={onAdd}>
          <UserPlus /> Add person
        </Button>
      </EmptyState>
    );
  const list = data
    .filter((p) => filter === "all" || p.relation === filter)
    .sort((a, b) => Math.abs(b.balance.net) - Math.abs(a.balance.net));
  return (
    <div className="space-y-3">
      <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1">
        {[{ value: "all" as const, short: "Everyone" }, ...RELATIONS].map(
          (r) => (
            <button
              key={r.value}
              type="button"
              onClick={() => setFilter(r.value)}
              className={cn(
                "shrink-0 rounded-full border px-3 py-1.5 text-sm",
                filter === r.value
                  ? "border-primary bg-primary text-primary-foreground"
                  : "hover:bg-muted",
              )}
            >
              {r.short}
            </button>
          ),
        )}
      </div>
      <div className="divide-y overflow-hidden rounded-2xl border bg-card">
        {list.map((p) => (
          <ActionRow
            key={p.id}
            title={p.name}
            description={
              Math.abs(p.balance.net) < 0.005
                ? "All settled up"
                : p.balance.net > 0
                  ? `Owes you ${formatAmount(p.balance.net)}`
                  : `You owe ${formatAmount(-p.balance.net)}`
            }
            actions={actionsFor(p)}
          >
            <Link
              to="/split/people/$personId"
              params={{ personId: String(p.id) }}
              // Their link goes in a reminder; load it before Remind is tapped.
              onPointerDown={() => p.balance.net > 0.004 && prefetchLinks(p.id)}
              className="flex items-center gap-3 bg-card px-4 py-3 active:bg-muted md:hover:bg-muted/60"
            >
              <PersonAvatar name={p.name} id={p.id} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{p.name}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {p.username ? `@${p.username} · ` : ""}
                  {relationLabel(p.relation)}
                </p>
              </div>
              {p.pendingClaims > 0 && (
                <span
                  className="rounded-full bg-primary px-1.5 py-0.5 text-[10px] font-semibold text-primary-foreground"
                  title="Says they paid you — confirm it"
                >
                  PAID?
                </span>
              )}
              <BalanceLabel net={p.balance.net} />
              <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
            </Link>
          </ActionRow>
        ))}
        {!list.length && (
          <p className="p-6 text-center text-sm text-muted-foreground">
            Nobody in this list.
          </p>
        )}
      </div>
      <SettleSheet value={settle} onClose={() => setSettle(null)} />
    </div>
  );
}

function GroupsTab({ onAdd }: { onAdd: () => void }) {
  const { data = [], isLoading } = useSplitGroups();
  if (isLoading) return <PageLoader />;
  if (!data.length)
    return (
      <EmptyState icon={<Users className="size-8" />} title="No groups yet">
        Make a group for a trip, your flat, office lunches or family events.
        <Button className="mt-3" onClick={onAdd}>
          <Users /> New group
        </Button>
      </EmptyState>
    );
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {data.map((g) => (
        <Link
          key={g.id}
          to="/split/groups/$groupId"
          params={{ groupId: String(g.id) }}
          className="flex items-center gap-3 rounded-2xl border bg-card p-4 active:bg-muted md:hover:shadow-md"
        >
          <CategoryIcon icon={g.icon} color={g.color} size="lg" />
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">{g.name}</p>
            <p className="truncate text-xs text-muted-foreground">
              {g.members.length + 1} people · spent {formatAmount(g.totalSpent)}
            </p>
            <div className="mt-1.5 flex -space-x-2">
              {g.members.slice(0, 5).map((m) => (
                <PersonAvatar
                  key={m.id}
                  name={m.name}
                  id={m.id}
                  className="size-6 text-[9px] ring-2 ring-card"
                />
              ))}
            </div>
          </div>
          <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
        </Link>
      ))}
    </div>
  );
}

function ActivityTab() {
  const { data = [], isLoading } = useSplits();
  if (isLoading) return <PageLoader />;
  if (!data.length)
    return (
      <EmptyState title="No shared expenses yet">
        Tap “Split an expense” to add one.
      </EmptyState>
    );
  return (
    <div className="divide-y overflow-hidden rounded-2xl border bg-card">
      {data.map((s) => (
        <SplitRow key={s.id} split={s} />
      ))}
    </div>
  );
}

/** Splits other people tagged me on. Read-only, but I choose whether my
 * share counts as an expense, and in which of my categories. */
function SharedTab() {
  const { data = [], isLoading } = useSharedSplits();
  const setAdded = useSetSharedAdded();
  const [picking, setPicking] = useState<SharedSplit | null>(null);
  if (isLoading) return <PageLoader />;
  if (!data.length)
    return (
      <EmptyState
        icon={<Users className="size-8" />}
        title="Nothing shared yet"
      >
        When a friend tags your @username on a split, it shows up here.
      </EmptyState>
    );
  return (
    <div className="divide-y overflow-hidden rounded-2xl border bg-card">
      {data.map((s) => {
        const added = s.decision === "added";
        // Filed in the catch-all because nothing matched their category.
        const needsPick = s.categoryMatch === "unmatched" && !!s.sourceCategory;
        return (
          <div key={s.id} className="flex items-center gap-3 px-4 py-3">
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{s.description}</p>
              <p className="truncate text-xs text-muted-foreground">
                {s.date} · from {s.ownerName} (@{s.ownerUsername}) · bill{" "}
                {formatAmount(s.total)}
              </p>
              {added && s.category && (
                <button
                  type="button"
                  onClick={() => setPicking(s)}
                  className={cn(
                    "mt-1.5 inline-flex max-w-full items-center gap-1.5 rounded-full border py-0.5 pr-2.5 pl-0.5 text-xs",
                    needsPick
                      ? "border-dashed border-primary text-primary"
                      : "hover:bg-muted",
                  )}
                >
                  <CategoryIcon
                    icon={s.category.icon}
                    color={s.category.color}
                    size="sm"
                  />
                  <span className="truncate">
                    {needsPick ? "Pick a category" : s.category.name}
                  </span>
                </button>
              )}
              <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs">
                {s.dispute === "open" && (
                  <span className="rounded-full bg-warning/15 px-2 py-0.5 font-medium">
                    Disputed
                  </span>
                )}
                <Link
                  to="/chat/$key"
                  params={{ key: `u${s.ownerId}` }}
                  className="inline-flex items-center gap-1 text-primary hover:underline"
                >
                  <MessagesSquare className="size-3.5" />
                  {s.dispute === "open" ? "Open chat" : "Chat or dispute"}
                </Link>
              </div>
            </div>
            <div className="text-right">
              <p className="tabular font-semibold text-expense">
                −{formatAmount(s.myShare)}
              </p>
              <label className="mt-1 flex items-center justify-end gap-1.5 text-xs text-muted-foreground">
                Add to expenses
                <Switch
                  checked={added}
                  disabled={setAdded.isPending}
                  onCheckedChange={(on) => {
                    // Nothing of mine matches their category: ask first.
                    if (on && !s.suggestedCategoryId) setPicking(s);
                    else
                      setAdded.mutate({
                        id: s.id,
                        decision: on ? "added" : "skipped",
                      });
                  }}
                />
              </label>
            </div>
          </div>
        );
      })}
      <SharedCategorySheet split={picking} onClose={() => setPicking(null)} />
    </div>
  );
}
