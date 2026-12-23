import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { MessagesSquare, Plus, UserPlus, Users } from "lucide-react";
import { useState } from "react";

import { PageHeader } from "@/components/common/page-header";
import { Segmented } from "@/components/common/segmented";
import { GroupSheet } from "@/components/split/group-sheet";
import { NeedsYou } from "@/components/split/needs-you";
import { PeopleTab } from "@/components/split/people-tab";
import {
  type EditablePerson,
  PersonSheet,
} from "@/components/split/person-sheet";
import {
  ActivityTab,
  GroupsTab,
  SharedTab,
} from "@/components/split/split-tabs";
import { Button } from "@/components/ui/button";
import { type GroupInput, useSplitSummary } from "@/hooks/use-splits";
import { formatAmount } from "@/lib/format";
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

      <NeedsYou />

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
