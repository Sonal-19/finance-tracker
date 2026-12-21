import { useSelector } from "@tanstack/react-form";

import {
  type AcceptShareFormValues,
  isAcceptReady,
  toAcceptPayload,
} from "@/_definitions/recurring.z";
import { ResponsiveSheet } from "@/components/common/responsive-sheet";
import { useAppForm } from "@/components/forms/app-form";
import { useActiveAccounts } from "@/hooks/use-accounts";
import { useActiveBooks } from "@/hooks/use-books";
import { useCategories } from "@/hooks/use-categories";
import {
  type SharedRecurring,
  useAnswerRecurringShare,
} from "@/hooks/use-recurring";
import { useSheetSession } from "@/hooks/use-sheet-session";
import { formatAmount, shortDate } from "@/lib/format";

import { FREQ_LABEL } from "./recurring-labels";

/** Accept a recurring entry someone shared with me, choosing where it's
 * filed. */
export function AcceptShareSheet({
  value,
  onClose,
}: {
  value: SharedRecurring | null;
  onClose: () => void;
}) {
  const { open, shown, session } = useSheetSession(value);
  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title={
        shown ? `Accept "${shown.rule.note || shown.category.name}"` : "Accept"
      }
      description={
        shown
          ? `${formatAmount(shown.amount)} ${FREQ_LABEL[shown.rule.frequency].toLowerCase()} from ${shortDate(shown.rule.nextRunDate)} will be added to your own transactions. ${shown.ownerName} keeps the schedule; you're told about every change.`
          : undefined
      }
    >
      {shown && (
        <AcceptShareForm key={session} value={shown} onClose={onClose} />
      )}
    </ResponsiveSheet>
  );
}

function AcceptShareForm({
  value,
  onClose,
}: {
  value: SharedRecurring;
  onClose: () => void;
}) {
  const { data: categories = [] } = useCategories();
  const { defaultAccount } = useActiveAccounts();
  const { defaultBook } = useActiveBooks();
  const answer = useAnswerRecurringShare();
  const type = value.rule.type;
  const form = useAppForm({
    defaultValues: {
      categoryId: value.suggestedCategoryId ?? null,
      accountId: null,
      bookId: null,
    } as AcceptShareFormValues,
    onSubmit: async ({ value: v }) => {
      if (!isAcceptReady(v, type)) return;
      try {
        await answer.mutateAsync({
          id: value.id,
          accept: true,
          ...toAcceptPayload(v),
        });
      } catch {
        return; // the mutation's onError already told the user
      }
      onClose();
    },
  });
  const noCategory = useSelector(
    form.store,
    (s) => s.values.categoryId === null,
  );
  const cats = categories.filter((c) => c.type === type);

  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        form.handleSubmit();
      }}
    >
      <form.AppField name="categoryId">
        {(f) => (
          <f.CategoryField
            categories={cats}
            legend="Your category"
            hint={
              noCategory && type === "debit"
                ? 'Not picked: it goes to "Shared expenses".'
                : undefined
            }
          />
        )}
      </form.AppField>
      <form.AppField name="accountId">
        {(f) => (
          <f.AccountField
            label={type === "credit" ? "Received in" : "Paid via"}
            fallback={defaultAccount?.id}
          />
        )}
      </form.AppField>
      <form.AppField name="bookId">
        {(f) => <f.BookField fallback={defaultBook?.id} />}
      </form.AppField>
      <form.AppForm>
        <form.SubmitButton
          size="lg"
          className="w-full"
          disabled={type === "credit" && noCategory}
          pending="Saving…"
        >
          Add to my recurring
        </form.SubmitButton>
      </form.AppForm>
    </form>
  );
}
