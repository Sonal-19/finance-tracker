import { CURRENCY_SYMBOL } from "$/lib/utils/currency";
import { useSelector } from "@tanstack/react-form";
import { useState } from "react";

import {
  type AccountFormValues,
  toAccountPayload,
  zAccountName,
  zOpeningBalance,
} from "@/_definitions/account.z";
import { CategoryIcon, COLORS } from "@/components/common/category-icon";
import { CollapsibleGrid } from "@/components/common/collapsible-grid";
import { ResponsiveSheet } from "@/components/common/responsive-sheet";
import { useAppForm } from "@/components/forms/app-form";
import { type AccountInput, useSaveAccount } from "@/hooks/use-accounts";
import { ACCOUNT_TYPES } from "@/lib/accounts";
import { fromAmount } from "@/lib/format";
import { cn } from "@/lib/utils";

export type EditableAccount = AccountInput & { id?: number };

const ICONS = [
  "landmark",
  "banknote",
  "credit-card",
  "wallet",
  "piggy-bank",
  "smartphone",
  "briefcase",
  "home",
];

/** Add / edit a payment method (bank, cash, card, wallet…). */
export function AccountSheet({
  value,
  onClose,
}: {
  value: EditableAccount | null;
  onClose: () => void;
}) {
  // The last value stays on screen while the sheet animates closed; each
  // opening gets a fresh form.
  const [shown, setShown] = useState(value);
  const [session, setSession] = useState(0);
  if (value && value !== shown) {
    setShown(value);
    setSession((s) => s + 1);
  }
  return (
    <ResponsiveSheet
      open={!!value}
      onOpenChange={(o) => !o && onClose()}
      title={shown?.id ? "Edit payment method" : "Add payment method"}
      description="Bank accounts, UPI apps, cash, credit cards, wallets — whatever you pay with."
    >
      {shown && <AccountForm key={session} value={shown} onClose={onClose} />}
    </ResponsiveSheet>
  );
}

function AccountForm({
  value,
  onClose,
}: {
  value: EditableAccount;
  onClose: () => void;
}) {
  const save = useSaveAccount();
  const form = useAppForm({
    defaultValues: {
      name: value.name,
      type: value.type,
      icon: value.icon,
      color: value.color,
      opening: value.openingBalance
        ? String(fromAmount(value.openingBalance))
        : "",
    } as AccountFormValues,
    onSubmit: async ({ value: v }) => {
      try {
        await save.mutateAsync({ id: value.id, ...toAccountPayload(v) });
      } catch {
        return; // the mutation's onError already told the user
      }
      onClose();
    },
  });
  const [type, icon, color] = useSelector(
    form.store,
    (s) => [s.values.type, s.values.icon, s.values.color] as const,
  );
  const named = useSelector(form.store, (s) => !!s.values.name.trim());
  const isCard = type === "credit_card";

  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        form.handleSubmit();
      }}
    >
      <form.Field name="type">
        {(f) => (
          <fieldset className="grid min-w-0 grid-cols-2 gap-2 sm:grid-cols-3">
            <legend className="sr-only">Type</legend>
            {ACCOUNT_TYPES.map((t) => (
              <button
                key={t.value}
                type="button"
                aria-pressed={f.state.value === t.value}
                onClick={() => {
                  // Follow the type's look unless the user customised it.
                  if (ACCOUNT_TYPES.some((x) => x.icon === icon)) {
                    form.setFieldValue("icon", t.icon);
                    form.setFieldValue("color", t.color);
                  }
                  f.handleChange(t.value);
                }}
                className={cn(
                  "flex items-center gap-2 rounded-xl border p-2 text-left text-sm",
                  f.state.value === t.value
                    ? "border-primary bg-accent"
                    : "hover:bg-muted",
                )}
              >
                <CategoryIcon icon={t.icon} color={t.color} size="sm" />
                {t.label}
              </button>
            ))}
          </fieldset>
        )}
      </form.Field>
      <div className="flex items-end gap-3">
        <CategoryIcon icon={icon} color={color} size="lg" />
        <form.AppField
          name="name"
          validators={{ onChange: zAccountName, onBlur: zAccountName }}
        >
          {(f) => (
            <f.TextField
              label="Name"
              className="flex-1"
              maxLength={40}
              placeholder={
                isCard
                  ? "SBI Credit Card"
                  : type === "cash"
                    ? "Cash"
                    : "HDFC Bank"
              }
            />
          )}
        </form.AppField>
      </div>
      <form.AppField name="opening" validators={{ onChange: zOpeningBalance }}>
        {(f) => (
          <f.AmountField
            negative
            label={
              isCard
                ? `Current outstanding (${CURRENCY_SYMBOL})`
                : `Current balance (${CURRENCY_SYMBOL})`
            }
            hint={
              isCard
                ? "What you already owe on this card, if anything."
                : "What's in it right now, before you start tracking. Can be changed later."
            }
            placeholder="0"
          />
        )}
      </form.AppField>
      <fieldset className="min-w-0 space-y-2">
        <legend className="mb-2 text-sm leading-none font-medium">Look</legend>
        <form.Field name="icon">
          {(f) => (
            <CollapsibleGrid
              selectedIndex={ICONS.indexOf(f.state.value)}
              className="grid-cols-[repeat(auto-fill,2.25rem)] gap-2"
            >
              {ICONS.map((i) => (
                <button
                  key={i}
                  type="button"
                  aria-label={i}
                  aria-pressed={f.state.value === i}
                  onClick={() => f.handleChange(i)}
                  className={cn(
                    "rounded-full p-0.5",
                    f.state.value === i && "ring-2 ring-ring",
                  )}
                >
                  <CategoryIcon icon={i} color={color} size="sm" />
                </button>
              ))}
            </CollapsibleGrid>
          )}
        </form.Field>
        <form.Field name="color">
          {(f) => (
            <div className="flex flex-wrap gap-2">
              {COLORS.slice(0, 12).map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-label={c}
                  aria-pressed={f.state.value === c}
                  onClick={() => f.handleChange(c)}
                  className={cn(
                    "size-7 rounded-full",
                    f.state.value === c &&
                      "ring-2 ring-ring ring-offset-2 ring-offset-card",
                  )}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          )}
        </form.Field>
      </fieldset>
      <form.AppForm>
        <form.SubmitButton
          size="lg"
          className="w-full"
          disabled={!named}
          pending="Saving…"
        >
          {value.id ? "Save" : "Add payment method"}
        </form.SubmitButton>
      </form.AppForm>
    </form>
  );
}
