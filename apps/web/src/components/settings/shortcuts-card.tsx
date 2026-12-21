import { type ShortcutMap, shortcutProblems } from "$/lib/utils/shortcuts";
import { useSelector } from "@tanstack/react-form";

import { SectionCard } from "@/components/app/section-card";
import { ShortcutEditor } from "@/components/app/shortcuts";
import { useAppForm } from "@/components/forms/app-form";
import { Button } from "@/components/ui/button";
import { useAdminShortcuts, useShortcutMap } from "@/hooks/use-shortcuts";
import { useSaveUserConfig } from "@/hooks/use-user-config";
import { useUiStore } from "@/stores/ui-store";

const same = (a: ShortcutMap, b: ShortcutMap) =>
  JSON.stringify(a) === JSON.stringify(b);

/** The user's own keyboard shortcuts, on top of the admin's defaults. */
export function ShortcutsCard() {
  const admin = useAdminShortcuts();
  const current = useShortcutMap();
  const update = useSaveUserConfig();
  const setShortcutsOpen = useUiStore((s) => s.setShortcutsOpen);

  // `current` is the default: until the user edits, newer saved shortcuts
  // show as they arrive.
  const form = useAppForm({
    defaultValues: { keys: current },
    onSubmit: async ({ value, formApi }) => {
      // Only what differs from the defaults is stored, so later changes to
      // the defaults still reach every other action.
      const own = Object.fromEntries(
        Object.entries(value.keys).filter(
          ([k, v]) => v !== admin[k as keyof ShortcutMap],
        ),
      );
      try {
        await update.mutateAsync({ SHORTCUTS: own });
      } catch {
        return; // the mutation's onError already told the user
      }
      formApi.reset(value); // untouched again: follows the saved shortcuts
    },
  });
  const keys = useSelector(form.store, (s) => s.values.keys);
  const dirty = !same(keys, current);
  const custom = Object.keys(keys).some(
    (k) => keys[k as keyof ShortcutMap] !== admin[k as keyof ShortcutMap],
  );

  return (
    <div id="shortcuts" className="scroll-mt-20">
      <SectionCard
        title="Keyboard shortcuts"
        action={
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setShortcutsOpen(true)}
          >
            Cheat sheet
          </Button>
        }
      >
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            form.handleSubmit();
          }}
        >
          <form.Field
            name="keys"
            validators={{
              onChange: ({ value }) =>
                Object.keys(shortcutProblems(value)).length
                  ? "Fix the shortcuts marked in red to save."
                  : undefined,
            }}
          >
            {(f) => (
              <ShortcutEditor
                value={f.state.value}
                base={admin}
                onChange={f.handleChange}
              />
            )}
          </form.Field>
          <div className="mt-4 flex flex-wrap justify-end gap-2">
            {custom && (
              <Button
                type="button"
                variant="ghost"
                disabled={update.isPending}
                onClick={() => {
                  form.setFieldValue("keys", admin);
                  form.handleSubmit();
                }}
              >
                Use defaults
              </Button>
            )}
            {dirty && (
              <Button
                type="button"
                variant="outline"
                onClick={() => form.reset({ keys: current })}
              >
                Cancel
              </Button>
            )}
            <form.AppForm>
              <form.SubmitButton disabled={!dirty} pending="Saving…">
                Save shortcuts
              </form.SubmitButton>
            </form.AppForm>
          </div>
        </form>
      </SectionCard>
    </div>
  );
}
