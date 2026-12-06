import { useSelector } from "@tanstack/react-form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { toTagUsername, zTagUsername } from "@/_definitions/people.z";
import { useAppForm } from "@/components/forms/app-form";
import { Button } from "@/components/ui/button";
import { api, call, callMsg } from "@/lib/api";

/** People who may not tag you on splits: block by @username, unblock. */
export function BlockedUsers() {
  const qc = useQueryClient();
  const { data: blocked = [] } = useQuery({
    queryKey: ["profile", "blocks"],
    queryFn: () => call(api.profile.blocks.get()),
  });
  const refresh = () =>
    qc.invalidateQueries({ queryKey: ["profile", "blocks"] });
  const block = useMutation({
    mutationFn: (username: string) =>
      callMsg(api.profile.blocks.post({ username })),
    onSuccess: ({ message }) => {
      toast.success(message);
      refresh();
    },
    onError: (e) => toast.error(e.message),
  });
  const unblock = useMutation({
    mutationFn: (username: string) =>
      callMsg(api.profile.blocks({ username }).delete()),
    onSuccess: refresh,
    onError: (e) => toast.error(e.message),
  });
  const form = useAppForm({
    defaultValues: { username: "" },
    onSubmit: async ({ value, formApi }) => {
      try {
        await block.mutateAsync(toTagUsername(value.username));
      } catch {
        return; // onError already told the user
      }
      formApi.reset();
    },
  });
  const empty = useSelector(form.store, (s) => !s.values.username.trim());

  return (
    <div className="mt-5 space-y-3 border-t pt-4">
      <form
        noValidate
        className="flex items-start gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          form.handleSubmit();
        }}
      >
        <form.AppField name="username" validators={{ onBlur: zTagUsername }}>
          {(f) => (
            <f.TextField
              label="Blocked from tagging you"
              className="flex-1"
              placeholder="@username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              maxLength={21}
            />
          )}
        </form.AppField>
        <form.AppForm>
          <form.SubmitButton
            variant="outline"
            className="mt-[1.375rem] h-11"
            disabled={empty}
          >
            Block
          </form.SubmitButton>
        </form.AppForm>
      </form>
      {blocked.map((b) => (
        <div
          key={b.username}
          className="flex items-center justify-between text-sm"
        >
          <span>
            @{b.username}{" "}
            <span className="text-muted-foreground">· {b.name}</span>
          </span>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => unblock.mutate(b.username)}
          >
            Unblock
          </Button>
        </div>
      ))}
    </div>
  );
}
