import { useSelector } from "@tanstack/react-form";

import { PERMISSION_INFO } from "@/components/admin/admin-common";
import { SectionCard } from "@/components/app/section-card";
import { useAppForm } from "@/components/forms/app-form";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  type AdminPermission,
  type AdminUserDetail,
  useSetPermissions,
} from "@/hooks/use-admin";

const ALL = PERMISSION_INFO.map((p) => p.key);

/** The admin's permissions: switches for the master, a read-out for others.
 * Key it by the saved permissions so a save starts it fresh. */
export function PermissionsCard({
  u,
  editable,
}: {
  u: AdminUserDetail;
  editable: boolean;
}) {
  const save = useSetPermissions();
  const isMasterTarget = !!u.masterSince;
  const canEdit = editable && !isMasterTarget;
  const form = useAppForm({
    defaultValues: { permissions: u.permissions as AdminPermission[] },
    onSubmit: async ({ value }) => {
      try {
        await save.mutateAsync({ id: u.id, permissions: value.permissions });
      } catch {
        // the mutation's onError already told the user
      }
    },
  });
  const draft = useSelector(form.store, (s) => s.values.permissions);
  const dirty =
    draft.length !== u.permissions.length ||
    draft.some((p) => !u.permissions.includes(p));
  const setDraft = (next: AdminPermission[]) =>
    form.setFieldValue("permissions", next);

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        form.handleSubmit();
      }}
    >
      <SectionCard
        title="Permissions"
        action={
          canEdit && (
            <div className="flex gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setDraft(draft.length === ALL.length ? [] : ALL)}
              >
                {draft.length === ALL.length ? "None" : "All"}
              </Button>
              <form.AppForm>
                <form.SubmitButton size="sm" disabled={!dirty}>
                  Save
                </form.SubmitButton>
              </form.AppForm>
            </div>
          )
        }
      >
        {isMasterTarget ? (
          <p className="text-sm text-muted-foreground">
            The master admin can do everything, including changing roles and
            giving other admins permissions.
          </p>
        ) : (
          <fieldset className="min-w-0">
            <legend className="sr-only">Permissions</legend>
            <p className="-mt-2 mb-3 text-sm text-muted-foreground">
              {canEdit
                ? "Choose what this admin may do. Changing roles and permissions stays with you."
                : "Set by the master admin."}
            </p>
            <ul className="grid gap-x-6 sm:grid-cols-2">
              {PERMISSION_INFO.map((p) => {
                const on = draft.includes(p.key);
                const id = `perm-${p.key}`;
                return (
                  <li
                    key={p.key}
                    className="flex items-start justify-between gap-3 border-b py-3"
                  >
                    <label htmlFor={id} className="min-w-0">
                      <span className="block text-sm font-medium">
                        {p.label}
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        {p.hint}
                      </span>
                    </label>
                    <Switch
                      id={id}
                      checked={on}
                      disabled={!canEdit}
                      onCheckedChange={(v) =>
                        setDraft(
                          v
                            ? [...draft, p.key]
                            : draft.filter((k) => k !== p.key),
                        )
                      }
                    />
                  </li>
                );
              })}
            </ul>
          </fieldset>
        )}
      </SectionCard>
    </form>
  );
}
