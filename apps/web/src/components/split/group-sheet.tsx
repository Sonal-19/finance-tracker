import { useSelector } from "@tanstack/react-form";
import { Check, UserPlus } from "lucide-react";
import { useState } from "react";
import { firstError } from "@/_definitions/form-fields.z";
import {
  type GroupFormValues,
  isGroupReady,
  zGroupMembers,
  zGroupName,
} from "@/_definitions/people.z";
import { CategoryIcon, COLORS } from "@/components/common/category-icon";
import { ResponsiveSheet } from "@/components/common/responsive-sheet";
import { useAppForm } from "@/components/forms/app-form";
import { Button } from "@/components/ui/button";
import { type GroupInput, usePeople, useSaveGroup } from "@/hooks/use-splits";
import { useSheetSession } from "@/hooks/use-sheet-session";
import { cn } from "@/lib/utils";
import { type EditablePerson, PersonSheet } from "./person-sheet";
import { PersonAvatar } from "./split-common";

const GROUP_ICONS = [
  "users",
  "plane",
  "home",
  "briefcase",
  "utensils",
  "car",
  "gift",
  "heart-pulse",
  "shopping-bag",
  "graduation-cap",
];

/** A blank "New person" (one object, so the sheet sees one opening). */
const NEW_PERSON: EditablePerson = { name: "", relation: "friend" };

type AddMember = (id: number) => void;

export function GroupSheet({
  value,
  onClose,
}: {
  value: (GroupInput & { id?: number }) | null;
  onClose: () => void;
}) {
  const { open, shown, session } = useSheetSession(value);
  /** Set while "New person" is open: adds whoever is saved to the form. */
  const [adding, setAdding] = useState<AddMember | null>(null);
  return (
    <>
      <ResponsiveSheet
        open={open}
        onOpenChange={(o) => !o && onClose()}
        title={shown?.id ? "Edit group" : "New group"}
        description="e.g. Goa trip, Flat 402, Office lunch gang, Cousins."
      >
        {shown && (
          <GroupForm
            key={session}
            value={shown}
            onClose={onClose}
            onNewPerson={(add) => setAdding(() => add)}
          />
        )}
      </ResponsiveSheet>
      {/* A sibling, not a child: its submit must not reach the group form. */}
      <PersonSheet
        value={adding ? NEW_PERSON : null}
        onClose={() => setAdding(null)}
        onSaved={(p) => adding?.(p.id)}
      />
    </>
  );
}

function GroupForm({
  value,
  onClose,
  onNewPerson,
}: {
  value: GroupInput & { id?: number };
  onClose: () => void;
  onNewPerson: (add: AddMember) => void;
}) {
  const { data: people = [] } = usePeople();
  const save = useSaveGroup();
  const form = useAppForm({
    defaultValues: {
      name: value.name,
      icon: value.icon,
      color: value.color,
      memberIds: value.memberIds,
    } as GroupFormValues,
    onSubmit: async ({ value: v }) => {
      if (!isGroupReady(v)) return;
      try {
        await save.mutateAsync({ id: value.id, ...v });
      } catch {
        return; // the mutation's onError already told the user
      }
      onClose();
    },
  });
  const [icon, color] = useSelector(
    form.store,
    (s) => [s.values.icon, s.values.color] as const,
  );
  const ready = useSelector(form.store, (s) => isGroupReady(s.values));

  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        form.handleSubmit();
      }}
    >
      <div className="flex items-end gap-3">
        <CategoryIcon icon={icon} color={color} size="lg" />
        <form.AppField
          name="name"
          validators={{ onChange: zGroupName, onBlur: zGroupName }}
        >
          {(f) => (
            <f.TextField
              label="Group name"
              className="flex-1"
              maxLength={60}
              placeholder="Goa trip"
            />
          )}
        </form.AppField>
      </div>
      <form.AppField name="icon">
        {(f) => <f.IconField icons={GROUP_ICONS} color={color} />}
      </form.AppField>
      <form.AppField name="color">
        {(f) => <f.ColorField colors={COLORS.slice(0, 12)} />}
      </form.AppField>
      <form.Field name="memberIds" validators={{ onChange: zGroupMembers }}>
        {(f) => {
          const ids = f.state.value;
          const toggle = (id: number) =>
            f.handleChange(
              ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id],
            );
          return (
            <fieldset className="min-w-0 space-y-2">
              <legend className="sr-only">Members</legend>
              <div className="flex items-center justify-between">
                <span
                  aria-hidden
                  className="text-sm leading-none font-medium"
                >
                  Members ({ids.length})
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    onNewPerson((id) =>
                      form.setFieldValue("memberIds", (m) => [...m, id]),
                    )
                  }
                >
                  <UserPlus /> New person
                </Button>
              </div>
              {people.length === 0 ? (
                <p className="rounded-xl border border-dashed p-4 text-center text-sm text-muted-foreground">
                  Add the people in this group first.
                </p>
              ) : (
                <div className="max-h-64 space-y-1 overflow-y-auto">
                  {people.map((p) => {
                    const on = ids.includes(p.id);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        aria-pressed={on}
                        onClick={() => toggle(p.id)}
                        className={cn(
                          "flex w-full items-center gap-3 rounded-xl border p-2 text-left",
                          on
                            ? "border-ring bg-accent"
                            : "border-transparent hover:bg-muted",
                        )}
                      >
                        <PersonAvatar
                          name={p.name}
                          id={p.id}
                          className="size-8 text-xs"
                        />
                        <span className="flex-1 truncate text-sm font-medium">
                          {p.name}
                        </span>
                        <span
                          className={cn(
                            "grid size-5 place-items-center rounded-full border",
                            on &&
                              "border-primary bg-primary text-primary-foreground",
                          )}
                        >
                          {on && <Check className="size-3.5" />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
              {f.state.meta.errors.length > 0 ? (
                <p role="alert" className="text-xs text-destructive">
                  {firstError(f.state.meta.errors)}
                </p>
              ) : (
                <p className="text-xs text-muted-foreground">
                  You are always part of your groups.
                </p>
              )}
            </fieldset>
          );
        }}
      </form.Field>
      <form.AppForm>
        <form.SubmitButton
          size="lg"
          className="w-full"
          disabled={!ready}
          pending="Saving…"
        >
          {value.id ? "Save group" : "Create group"}
        </form.SubmitButton>
      </form.AppForm>
    </form>
  );
}
