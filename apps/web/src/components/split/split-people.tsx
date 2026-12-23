import { formOptions, useSelector } from "@tanstack/react-form";
import { Check, UserPlus } from "lucide-react";
import { useState } from "react";

import { blankSplit, idOf, keyOf, type SplitKey } from "@/_definitions/split.z";
import { withForm } from "@/components/forms/app-form";
import { PersonFace } from "@/components/split/person-face";
import { Button } from "@/components/ui/button";
import { usePeople, useSplitGroups } from "@/hooks/use-splits";
import { cn } from "@/lib/utils";

import { type EditablePerson, PersonSheet } from "./person-sheet";

export const splitFormOptions = formOptions({ defaultValues: blankSplit() });

const pill = (on: boolean) =>
  cn(
    "shrink-0 rounded-full border px-3.5 py-2 text-sm",
    on ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted",
  );

/** A participant's display name ("You" for the user). */
export function useNameOf() {
  const { data: people = [] } = usePeople();
  return (k: SplitKey) =>
    k === "me" ? "You" : (people.find((p) => p.id === Number(k))?.name ?? "?");
}

/** Group chips; picking one selects its members and resets the payer. */
export const SplitGroupPicker = withForm({
  ...splitFormOptions,
  render: function Render({ form }) {
    const { data: groups = [] } = useSplitGroups();
    if (!groups.length) return null;
    return (
      <form.Field name="groupId">
        {(f) => {
          const pick = (id: number | null) => {
            const g = groups.find((x) => x.id === id);
            // The others first, so the draft written on the group change
            // already holds them.
            if (g)
              form.setFieldValue(
                "selected",
                ["me", ...g.members.map((m) => keyOf(m.id))],
                { dontRunListeners: true },
              );
            form.setFieldValue("paidBy", "me", { dontRunListeners: true });
            f.handleChange(id);
          };
          return (
            <fieldset className="min-w-0">
              <legend className="mb-2 text-sm leading-none font-medium">
                Group (optional)
              </legend>
              <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1">
                <button
                  type="button"
                  aria-pressed={f.state.value === null}
                  onClick={() => pick(null)}
                  className={pill(f.state.value === null)}
                >
                  No group
                </button>
                {groups.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    aria-pressed={f.state.value === g.id}
                    onClick={() => pick(g.id)}
                    className={cn(
                      "flex items-center gap-1.5",
                      pill(f.state.value === g.id),
                    )}
                  >
                    {g.name}
                  </button>
                ))}
              </div>
            </fieldset>
          );
        }}
      </form.Field>
    );
  },
});

/** Who shares the bill (group members first), plus "New person". Opened from
 * someone's page (`pinnedId`), you and they come first in a section of their
 * own, everyone else below. */
export const SplitParticipants = withForm({
  ...splitFormOptions,
  props: { pinnedId: undefined as number | undefined },
  render: function Render({ form, pinnedId }) {
    const { data: people = [] } = usePeople();
    const { data: groups = [] } = useSplitGroups();
    const nameOf = useNameOf();
    const groupId = useSelector(form.store, (s) => s.values.groupId);
    const [addPerson, setAddPerson] = useState<EditablePerson | null>(null);

    // Group members first, then everyone else.
    const memberIds = new Set(
      groups.find((g) => g.id === groupId)?.members.map((m) => m.id) ?? [],
    );
    const ordered = [...people].sort(
      (a, b) => Number(memberIds.has(b.id)) - Number(memberIds.has(a.id)),
    );

    const pinned = people.find((p) => p.id === pinnedId);
    const sections: { label: string | null; keys: SplitKey[] }[] = pinned
      ? [
          {
            label: `You and ${pinned.name.split(" ")[0]}`,
            keys: ["me", keyOf(pinned.id)],
          },
          {
            label: "Everyone else",
            keys: ordered.filter((p) => p !== pinned).map((p) => keyOf(p.id)),
          },
        ]
      : [{ label: null, keys: ["me", ...ordered.map((p) => keyOf(p.id))] }];

    return (
      <form.Field name="selected">
        {(f) => {
          const toggle = (k: SplitKey) => {
            const on = f.state.value.includes(k);
            if (on && form.getFieldValue("paidBy") === k)
              form.setFieldValue("paidBy", "me", { dontRunListeners: true });
            f.handleChange(
              on ? f.state.value.filter((x) => x !== k) : [...f.state.value, k],
            );
          };
          return (
            <fieldset className="min-w-0">
              <legend className="sr-only">Split between</legend>
              <div className="flex items-center justify-between">
                <span aria-hidden className="text-sm leading-none font-medium">
                  Split between
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setAddPerson({ name: "", relation: "friend" })}
                >
                  <UserPlus /> New person
                </Button>
              </div>
              {sections.map(
                ({ label, keys }) =>
                  keys.length > 0 && (
                    <div
                      key={label ?? "all"}
                      role="group"
                      aria-label={label ?? "People"}
                    >
                      {label && (
                        <p className="mt-3 text-xs text-muted-foreground">
                          {label}
                        </p>
                      )}
                      <div className="mt-2 flex flex-wrap gap-2">
                        {keys.map((k) => {
                          const on = f.state.value.includes(k);
                          return (
                            <button
                              key={k}
                              type="button"
                              aria-pressed={on}
                              onClick={() => toggle(k)}
                              className={cn(
                                "flex items-center gap-1.5 rounded-full border py-1 pr-3 pl-1 text-sm transition-colors",
                                on
                                  ? "border-primary bg-accent text-accent-foreground"
                                  : "text-muted-foreground hover:bg-muted",
                              )}
                            >
                              <PersonFace
                                name={nameOf(k)}
                                personId={idOf(k)}
                                className="size-7 text-[10px]"
                              />
                              {nameOf(k)}
                              {on && <Check className="size-3.5" />}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ),
              )}
              {people.length === 0 && (
                <p className="mt-2 text-xs text-muted-foreground">
                  Add friends, office colleagues or relatives with “New person”.
                </p>
              )}
              <PersonSheet
                value={addPerson}
                onClose={() => setAddPerson(null)}
                onSaved={(p) =>
                  form.setFieldValue("selected", (prev) => [
                    ...prev,
                    keyOf(p.id),
                  ])
                }
              />
            </fieldset>
          );
        }}
      </form.Field>
    );
  },
});

/** Who paid, from those splitting it (hidden while it's only you). */
export const SplitPaidBy = withForm({
  ...splitFormOptions,
  render: function Render({ form }) {
    const selected = useSelector(form.store, (s) => s.values.selected);
    const nameOf = useNameOf();
    if (selected.length < 2) return null;
    return (
      <form.Field name="paidBy">
        {(f) => (
          <fieldset className="min-w-0">
            <legend className="mb-2 text-sm leading-none font-medium">
              Paid by
            </legend>
            <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1">
              {selected.map((k) => (
                <button
                  key={k}
                  type="button"
                  aria-pressed={f.state.value === k}
                  onClick={() => f.handleChange(k)}
                  className={pill(f.state.value === k)}
                >
                  {nameOf(k)}
                </button>
              ))}
            </div>
          </fieldset>
        )}
      </form.Field>
    );
  },
});
