import { useSelector } from "@tanstack/react-form";
import {
  type ContributionFormValues,
  type GoalFormValues,
  isContributionReady,
  isGoalReady,
  toContributionPayload,
  toGoalPayload,
  zContributionAmount,
  zContributionDate,
  zGoalDate,
  zGoalName,
  zGoalTarget,
} from "@/_definitions/goal.z";
import { COLORS } from "@/components/common/category-icon";
import { ResponsiveSheet } from "@/components/common/responsive-sheet";
import { useAppForm } from "@/components/forms/app-form";
import {
  type Goal,
  useGoalContribution,
  useSaveGoal,
} from "@/hooks/use-finance";
import { useSheetSession } from "@/hooks/use-sheet-session";
import { fromAmount, todayStr, ymd } from "@/lib/format";
import { CURRENCY_SYMBOL } from "$/lib/utils/currency";

const GOAL_ICONS = [
  "piggy-bank",
  "shield",
  "plane",
  "car",
  "home",
  "graduation-cap",
  "smartphone",
  "gift",
  "bike",
  "target",
];

/** New / edit savings goal. */
export function GoalSheet({
  value,
  onClose,
}: {
  value: Goal | "new" | null;
  onClose: () => void;
}) {
  const { open, shown, session } = useSheetSession(value);
  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title={shown === "new" ? "New savings goal" : "Edit goal"}
    >
      {shown && <GoalForm key={session} value={shown} onClose={onClose} />}
    </ResponsiveSheet>
  );
}

function GoalForm({
  value,
  onClose,
}: {
  value: Goal | "new";
  onClose: () => void;
}) {
  const save = useSaveGoal();
  const form = useAppForm({
    defaultValues: (value === "new"
      ? {
          name: "",
          target: "",
          targetDate: "",
          color: "#10b981",
          icon: "piggy-bank",
        }
      : {
          name: value.name,
          target: String(fromAmount(value.target)),
          targetDate: value.targetDate ? ymd(value.targetDate) : "",
          color: value.color,
          icon: value.icon,
        }) as GoalFormValues,
    onSubmit: async ({ value: v }) => {
      try {
        await save.mutateAsync({
          id: value === "new" ? undefined : value.id,
          ...toGoalPayload(v),
        });
      } catch {
        return; // the mutation's onError already told the user
      }
      onClose();
    },
  });
  const color = useSelector(form.store, (s) => s.values.color);
  const ready = useSelector(form.store, (s) => isGoalReady(s.values));

  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        form.handleSubmit();
      }}
    >
      <form.AppField
        name="name"
        validators={{ onChange: zGoalName, onBlur: zGoalName }}
      >
        {(f) => (
          <f.TextField
            label="Goal name"
            maxLength={60}
            placeholder="Emergency fund"
          />
        )}
      </form.AppField>
      <div className="grid grid-cols-2 gap-3">
        <form.AppField
          name="target"
          validators={{ onChange: zGoalTarget, onBlur: zGoalTarget }}
        >
          {(f) => (
            <f.AmountField
              label={`Target (${CURRENCY_SYMBOL})`}
              placeholder="100000"
            />
          )}
        </form.AppField>
        <form.AppField name="targetDate" validators={{ onBlur: zGoalDate }}>
          {(f) => <f.DateField label="Target date" min={todayStr()} />}
        </form.AppField>
      </div>
      <form.AppField name="icon">
        {(f) => <f.IconField icons={GOAL_ICONS} color={color} />}
      </form.AppField>
      <form.AppField name="color">
        {(f) => <f.ColorField colors={COLORS} />}
      </form.AppField>
      <form.AppForm>
        <form.SubmitButton
          size="lg"
          className="w-full"
          disabled={!ready}
          pending="Saving…"
        >
          Save goal
        </form.SubmitButton>
      </form.AppForm>
    </form>
  );
}

export type ContributionTarget = { goal: Goal; mode: "add" | "withdraw" };

/** Add money to a goal, or take some out. */
export function ContributionSheet({
  value,
  onClose,
}: {
  value: ContributionTarget | null;
  onClose: () => void;
}) {
  const { open, shown, session } = useSheetSession(value);
  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title={shown?.goal.name ?? "Goal"}
    >
      {shown && (
        <ContributionForm key={session} value={shown} onClose={onClose} />
      )}
    </ResponsiveSheet>
  );
}

function ContributionForm({
  value,
  onClose,
}: {
  value: ContributionTarget;
  onClose: () => void;
}) {
  const add = useGoalContribution();
  const form = useAppForm({
    defaultValues: {
      mode: value.mode,
      amount: "",
      date: todayStr(),
    } as ContributionFormValues,
    onSubmit: async ({ value: v }) => {
      try {
        await add.mutateAsync({
          id: value.goal.id,
          ...toContributionPayload(v),
        });
      } catch {
        return; // the mutation's onError already told the user
      }
      onClose();
    },
  });
  const mode = useSelector(form.store, (s) => s.values.mode);
  const ready = useSelector(form.store, (s) => isContributionReady(s.values));

  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        form.handleSubmit();
      }}
    >
      <form.AppField name="mode">
        {(f) => (
          <f.SegmentedField
            legend="Add or withdraw"
            options={
              [
                { value: "add", label: "Add money" },
                { value: "withdraw", label: "Withdraw" },
              ] as const
            }
          />
        )}
      </form.AppField>
      <form.AppField
        name="amount"
        validators={{
          onChange: zContributionAmount,
          onBlur: zContributionAmount,
        }}
      >
        {(f) => (
          <f.AmountField
            label={`Amount (${CURRENCY_SYMBOL})`}
            autoFocus
            placeholder="5000"
          />
        )}
      </form.AppField>
      <form.AppField
        name="date"
        validators={{ onChange: zContributionDate, onBlur: zContributionDate }}
      >
        {(f) => <f.DateField label="Date" />}
      </form.AppField>
      <form.AppForm>
        <form.SubmitButton
          size="lg"
          className="w-full"
          disabled={!ready}
          pending="Saving…"
        >
          {mode === "add" ? "Add to goal" : "Withdraw from goal"}
        </form.SubmitButton>
      </form.AppForm>
    </form>
  );
}
