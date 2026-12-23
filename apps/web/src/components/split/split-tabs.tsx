import { Link } from "@tanstack/react-router";
import {
  AlertTriangle,
  Check,
  ChevronRight,
  MessagesSquare,
  Users,
} from "lucide-react";
import { useState } from "react";

import { CategoryIcon } from "@/components/common/category-icon";
import { EmptyState, PageLoader } from "@/components/common/states";
import { PersonFace } from "@/components/split/person-face";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { useAgreeSplit, useDisputeSplit } from "@/hooks/use-split-answers";
import {
  type SharedSplit,
  useSetSharedAdded,
  useSharedSplits,
  useSplitGroups,
  useSplits,
} from "@/hooks/use-splits";
import { formatAmount } from "@/lib/format";
import { cn } from "@/lib/utils";

import { type Disputable, DisputeSheet } from "./dispute-sheet";
import { SharedCategorySheet } from "./shared-category-sheet";
import { BillPill } from "./split-common";
import { SplitRow } from "./split-row";

// The Split page's other tabs: groups, activity and "Shared with me".

export function GroupsTab({ onAdd }: { onAdd: () => void }) {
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
                <PersonFace
                  key={m.id}
                  name={m.name}
                  personId={m.id}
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

export function ActivityTab() {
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
export function SharedTab() {
  const { data = [], isLoading } = useSharedSplits();
  const setAdded = useSetSharedAdded();
  const agree = useAgreeSplit();
  const dispute = useDisputeSplit();
  const [picking, setPicking] = useState<SharedSplit | null>(null);
  const [disputing, setDisputing] = useState<Disputable | null>(null);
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
                {s.dispute === "open" ? (
                  <BillPill>Disputed</BillPill>
                ) : (
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 text-primary hover:underline"
                    onClick={() => setDisputing(s)}
                  >
                    <AlertTriangle className="size-3.5" />
                    Dispute
                  </button>
                )}
                <Link
                  to="/chat/$key"
                  params={{ key: `u${s.ownerId}` }}
                  className="inline-flex items-center gap-1 text-primary hover:underline"
                >
                  <MessagesSquare className="size-3.5" />
                  Chat
                </Link>
              </div>
            </div>
            <div className="text-right">
              <p className="tabular font-semibold text-expense">
                −{formatAmount(s.myShare)}
              </p>
              {s.agreement === "awaiting" ? (
                <Button
                  size="sm"
                  className="mt-1"
                  disabled={agree.isPending}
                  onClick={() => agree.mutate(s.id)}
                >
                  <Check /> Agree
                </Button>
              ) : (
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
              )}
            </div>
          </div>
        );
      })}
      <DisputeSheet
        split={disputing}
        onClose={() => setDisputing(null)}
        onSubmit={(reason) => {
          if (!disputing) return;
          dispute.mutate({ id: disputing.id, reason });
          setDisputing(null);
        }}
      />
      <SharedCategorySheet split={picking} onClose={() => setPicking(null)} />
    </div>
  );
}
