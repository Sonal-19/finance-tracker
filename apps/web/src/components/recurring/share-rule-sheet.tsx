import { CURRENCY_SYMBOL } from "$/lib/utils/currency";
import { useSelector } from "@tanstack/react-form";
import { Link } from "@tanstack/react-router";
import { RotateCcw, Users, X } from "lucide-react";

import { inputToAmount } from "@/_definitions/form-fields.z";
import {
  isShareRuleReady,
  type ShareRow,
  type ShareRuleFormValues,
  toShareRulePayload,
} from "@/_definitions/recurring.z";
import { ResponsiveSheet } from "@/components/common/responsive-sheet";
import { useAppForm } from "@/components/forms/app-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  type RecurringRule,
  useSaveRecurringShares,
} from "@/hooks/use-recurring";
import { useSheetSession } from "@/hooks/use-sheet-session";
import { usePeople, useSplitGroups } from "@/hooks/use-splits";
import { formatAmount, fromAmount } from "@/lib/format";
import { cn } from "@/lib/utils";

import { STATUS_LABEL } from "./recurring-labels";

/** Pick tagged people (or a group's) and each one's share of a rule. */
export function ShareRuleSheet({
  rule,
  onClose,
}: {
  rule: RecurringRule | null;
  onClose: () => void;
}) {
  const { open, shown, session } = useSheetSession(rule);
  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title={`Share "${shown?.note || shown?.category.name || ""}"`}
      description="Each person gets an invitation. Once they accept, their share repeats in their own account on your schedule, and they're notified when you change it."
    >
      {shown && <ShareRuleForm key={session} rule={shown} onClose={onClose} />}
    </ResponsiveSheet>
  );
}

function ShareRuleForm({
  rule,
  onClose,
}: {
  rule: RecurringRule;
  onClose: () => void;
}) {
  const { data: people = [] } = usePeople();
  const { data: groups = [] } = useSplitGroups();
  const save = useSaveRecurringShares();
  const form = useAppForm({
    defaultValues: {
      rows: rule.shares.map((s) => ({
        personId: s.personId,
        amount: String(fromAmount(s.amount)),
      })),
    } as ShareRuleFormValues,
    onSubmit: async ({ value }) => {
      if (!isShareRuleReady(value)) return;
      try {
        await save.mutateAsync({ id: rule.id, ...toShareRulePayload(value) });
      } catch {
        return; // the mutation's onError already told the user
      }
      onClose();
    },
  });
  const rows = useSelector(form.store, (s) => s.values.rows);
  const ready = useSelector(form.store, (s) => isShareRuleReady(s.values));

  const tagged = people.filter((p) => p.linkedUserId && p.username);
  const untagged = people.length - tagged.length;
  const statusOf = (personId: number) =>
    rule.shares.find((s) => s.personId === personId)?.status;
  const has = (id: number) => rows.some((r) => r.personId === id);
  /** Each one's part when the rule is split equally with me. */
  const equal = (n: number) =>
    String(fromAmount(Math.round(rule.amount / (n + 1))));
  const setRows = (next: ShareRow[]) => form.setFieldValue("rows", next);

  const toggle = (id: number) =>
    setRows(
      has(id)
        ? rows.filter((r) => r.personId !== id)
        : [...rows, { personId: id, amount: equal(rows.length + 1) }],
    );
  const addGroup = (memberIds: number[]) => {
    const ids = memberIds.filter(
      (id) => tagged.some((p) => p.id === id) && !has(id),
    );
    const next = [
      ...rows,
      ...ids.map((personId) => ({ personId, amount: "" })),
    ];
    setRows(
      next.map((r) => ({ ...r, amount: r.amount || equal(next.length) })),
    );
  };
  const totalShared = rows.reduce((a, r) => a + inputToAmount(r.amount), 0);
  const groupsWithTagged = groups.filter((g) =>
    g.members.some((m) => tagged.some((p) => p.id === m.id)),
  );

  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        form.handleSubmit();
      }}
    >
      {tagged.length === 0 ? (
        <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">
          Only people tagged with a username can get a shared entry.{" "}
          <Link to="/split" className="text-primary underline">
            Add someone by @username
          </Link>{" "}
          in Split &amp; share first.
        </p>
      ) : (
        <>
          {groupsWithTagged.length > 0 && (
            <fieldset className="min-w-0">
              <legend className="mb-2 text-sm leading-none font-medium">
                Add a group
              </legend>
              <div className="flex flex-wrap gap-2">
                {groupsWithTagged.map((g) => (
                  <Button
                    key={g.id}
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => addGroup(g.members.map((m) => m.id))}
                  >
                    <Users /> {g.name}
                  </Button>
                ))}
              </div>
            </fieldset>
          )}
          <fieldset className="min-w-0">
            <legend className="mb-2 text-sm leading-none font-medium">
              People
            </legend>
            <div className="flex flex-wrap gap-2">
              {tagged.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  aria-pressed={has(p.id)}
                  onClick={() => toggle(p.id)}
                  className={cn(
                    "rounded-full border px-3 py-1 text-sm",
                    has(p.id)
                      ? "border-ring bg-accent font-medium"
                      : "hover:bg-muted",
                  )}
                >
                  {p.name}{" "}
                  <span className="text-xs text-muted-foreground">
                    @{p.username}
                  </span>
                </button>
              ))}
            </div>
            {untagged > 0 && (
              <p className="mt-2 text-xs text-muted-foreground">
                {untagged} {untagged === 1 ? "person isn't" : "people aren't"}{" "}
                tagged with a username, so they aren't listed.
              </p>
            )}
          </fieldset>
        </>
      )}

      {rows.length > 0 && (
        <fieldset className="min-w-0 space-y-2 rounded-xl border p-3">
          <legend className="sr-only">Each one's share</legend>
          <div className="flex items-center justify-between gap-2">
            <span aria-hidden className="text-sm leading-none font-medium">
              Each one's share ({CURRENCY_SYMBOL})
            </span>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() =>
                setRows(rows.map((r) => ({ ...r, amount: equal(rows.length) })))
              }
            >
              Split equally with me
            </Button>
          </div>
          {rows.map((r, i) => {
            const p = people.find((x) => x.id === r.personId);
            const st = statusOf(r.personId);
            return (
              <div key={r.personId} className="flex items-center gap-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm">{p?.name}</p>
                  {st && (
                    <p className="text-xs text-muted-foreground">
                      {STATUS_LABEL[st]}
                      {st === "declined" &&
                        r.reinvite &&
                        " · will be invited again"}
                    </p>
                  )}
                </div>
                {st === "declined" && (
                  <Button
                    type="button"
                    size="icon-sm"
                    variant={r.reinvite ? "secondary" : "ghost"}
                    aria-label="Invite again"
                    aria-pressed={!!r.reinvite}
                    title="Invite again"
                    onClick={() =>
                      form.setFieldValue(`rows[${i}].reinvite`, !r.reinvite)
                    }
                  >
                    <RotateCcw />
                  </Button>
                )}
                <form.Field name={`rows[${i}].amount`}>
                  {(f) => (
                    <Input
                      className="w-28 text-right tabular"
                      inputMode="decimal"
                      aria-label={`${p?.name}'s share`}
                      aria-invalid={!(inputToAmount(f.state.value) > 0)}
                      value={f.state.value}
                      onChange={(e) =>
                        f.handleChange(e.target.value.replace(/[^\d.]/g, ""))
                      }
                      onBlur={f.handleBlur}
                    />
                  )}
                </form.Field>
                <Button
                  type="button"
                  size="icon-sm"
                  variant="ghost"
                  aria-label={`Remove ${p?.name}`}
                  onClick={() => toggle(r.personId)}
                >
                  <X />
                </Button>
              </div>
            );
          })}
          <p className="text-xs text-muted-foreground">
            Shared {formatAmount(totalShared)} of {formatAmount(rule.amount)}.
            Your own entry stays at {formatAmount(rule.amount)}; change it if it
            should be just your part.
          </p>
        </fieldset>
      )}

      <form.AppForm>
        <form.SubmitButton
          size="lg"
          className="w-full"
          disabled={!ready || (!rows.length && !rule.shares.length)}
          pending="Saving…"
        >
          {rows.some((r) => !statusOf(r.personId) || r.reinvite)
            ? "Save & send invitations"
            : rows.length
              ? "Save"
              : "Stop sharing"}
        </form.SubmitButton>
      </form.AppForm>
    </form>
  );
}
