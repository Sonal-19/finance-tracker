import { Link, useNavigate } from "@tanstack/react-router";
import {
  ChevronRight,
  HandCoins,
  MessagesSquare,
  Pencil,
  Receipt,
  Share2,
  UserPlus,
  Users,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { ActionRow, type RowAction } from "@/components/common/action-row";
import { EmptyState, PageLoader } from "@/components/common/states";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/use-auth";
import {
  personShareUrl,
  useCachedPersonShares,
  usePrefetchPersonShares,
} from "@/hooks/use-person-shares";
import { usePeople } from "@/hooks/use-splits";
import { formatAmount } from "@/lib/format";
import {
  type Relation,
  relationLabel,
  RELATIONS,
  reminderText,
  sendReminder,
} from "@/lib/split";
import { cn } from "@/lib/utils";
import { useSplitSheet } from "@/stores/split-sheet-store";

import type { EditablePerson } from "./person-sheet";
import { SettleSheet, type SettleTarget } from "./settle-sheet";
import { BalanceLabel, PersonAvatar } from "./split-common";

/** The Split page's "People" tab: balances per person, filtered by relation. */
export function PeopleTab({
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
            linkedUserId: p.linkedUserId,
            splitMode: p.splitMode,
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
              <PersonAvatar
                name={p.name}
                id={p.id}
                face={p.avatar}
                userId={p.linkedUserId}
              />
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
