import { useSelector } from "@tanstack/react-form";
import { AtSign, UserCheck } from "lucide-react";

import { toTagUsername, zTagUsername } from "@/_definitions/people.z";
import { SectionCard } from "@/components/app/section-card";
import { confirm } from "@/components/common/confirm-dialog";
import { useAppForm } from "@/components/forms/app-form";
import { Button } from "@/components/ui/button";
import { useTagPerson, useUntagPerson } from "@/hooks/use-splits";

/**
 * Tag a person added before they joined (or untag them). Tagging shares every
 * split they're on so far, so nobody has to be deleted and re-added.
 */
export function PersonTag({
  personId,
  name,
  username,
}: {
  personId: number;
  name: string;
  username: string | null;
}) {
  const untag = useUntagPerson();
  const first = name.split(" ")[0] ?? name;

  if (username)
    return (
      <SectionCard>
        <div className="flex items-center gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-accent text-accent-foreground">
            <UserCheck className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium">On the app as @{username}</p>
            <p className="text-xs text-muted-foreground">
              {first} sees your splits with them under “Shared with me”.
            </p>
          </div>
          <Button
            variant="ghost"
            size="sm"
            disabled={untag.isPending}
            onClick={async () => {
              if (
                await confirm({
                  title: `Untag @${username}?`,
                  description: `${first} stops seeing your splits, and any copies in their own books are removed. Your splits and balance stay as they are.`,
                  confirmText: "Untag",
                  destructive: true,
                })
              )
                untag.mutate(personId);
            }}
          >
            Untag
          </Button>
        </div>
      </SectionCard>
    );

  return (
    <SectionCard title={`Is ${first} on the app now?`}>
      <TagForm personId={personId} first={first} />
    </SectionCard>
  );
}

function TagForm({ personId, first }: { personId: number; first: string }) {
  const tag = useTagPerson();
  const form = useAppForm({
    defaultValues: { username: "" },
    onSubmit: async ({ value, formApi }) => {
      try {
        await tag.mutateAsync({
          id: personId,
          username: toTagUsername(value.username),
        });
      } catch {
        return; // the mutation's onError already told the user
      }
      formApi.reset();
    },
  });
  const empty = useSelector(form.store, (s) => !s.values.username.trim());

  return (
    <form
      noValidate
      className="space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        form.handleSubmit();
      }}
    >
      <div className="flex items-start gap-2">
        <form.AppField name="username" validators={{ onBlur: zTagUsername }}>
          {(f) => (
            <f.TextField
              label={`${first}'s username`}
              className="flex-1 [&>label]:sr-only"
              icon={<AtSign />}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              maxLength={21}
              placeholder="username"
            />
          )}
        </form.AppField>
        <form.AppForm>
          <form.SubmitButton className="h-11" disabled={empty} pending="Tag">
            Tag
          </form.SubmitButton>
        </form.AppForm>
      </div>
      <p className="text-xs text-muted-foreground">
        Every split you've already added with {first} is shared with them too,
        so there's no need to remove and re-add them.
      </p>
    </form>
  );
}
