import {
  DEFAULT_SHORTCUTS,
  resolveShortcuts,
  shortcutProblems,
} from "$/lib/utils/shortcuts";
import { formOptions } from "@tanstack/react-form";

import {
  type SystemConfigFormValues,
  zFxFallback,
  zMaxPasskeys,
  zNoticeMessage,
  zScanLimit,
} from "@/_definitions/system-config.z";
import { SectionCard } from "@/components/app/section-card";
import { ShortcutEditor } from "@/components/app/shortcuts";
import {
  hasErrors,
  ThemeEditor,
  themeReport,
} from "@/components/app/theme-editor";
import { withForm } from "@/components/forms/app-form";
import { useReceiptConfig } from "@/hooks/use-receipt-scan";

// One `withForm` per card of the system config form (routes/_admin/
// system-config.tsx). Every admin-editable SYSTEM_CONFIG key needs a field
// in one of these: see docs/HOW_TO_ADD_SYSTEM_CONFIG_FIELD.md.

export const systemConfigOptions = formOptions({
  defaultValues: {} as SystemConfigFormValues,
});

const ROW = "items-start p-0";

export const SignInSection = withForm({
  ...systemConfigOptions,
  render: function Render({ form }) {
    return (
      <SectionCard title="Sign-in">
        <div className="space-y-4">
          <form.AppField name="config.AUTH.REGISTRATION_ENABLED">
            {(f) => (
              <f.SwitchField
                className={ROW}
                label="Allow new sign-ups"
                hint="When off, nobody can create an account. Existing users can still log in."
              />
            )}
          </form.AppField>
          <form.AppField name="config.AUTH.REGISTRATION_OTP_REQUIRED">
            {(f) => (
              <f.SwitchField
                className={ROW}
                label="Verify email on sign-up"
                hint="When on, new users must enter a 6-digit code emailed to them. Needs the email key set on the server. When off, accounts are created without verification."
              />
            )}
          </form.AppField>
          <form.AppField name="config.AUTH.APPLE_LOGIN_ENABLED">
            {(f) => (
              <f.SwitchField
                className={ROW}
                label="Continue with Apple"
                hint="Sign-in, sign-up and linking with Apple. When off, linked accounts are kept but can't be used to sign in."
              />
            )}
          </form.AppField>
          <form.AppField name="config.AUTH.GOOGLE_LOGIN_ENABLED">
            {(f) => (
              <f.SwitchField
                className={ROW}
                label="Continue with Google"
                hint="Sign-in, sign-up and linking with Google. When off, linked accounts are kept but can't be used to sign in."
              />
            )}
          </form.AppField>
          <form.AppField name="config.AUTH.PASSKEY_LOGIN_ENABLED">
            {(f) => (
              <f.SwitchField
                className={ROW}
                label="Sign in with passkey"
                hint="When off, the passkey button is hidden and no new passkeys can be added. Saved passkeys are kept."
              />
            )}
          </form.AppField>
          <form.AppField
            name="maxPasskeys"
            validators={{ onChange: zMaxPasskeys }}
          >
            {(f) => (
              <f.TextField
                label="Passkeys per user"
                hint="0 means unlimited. Lowering it doesn't remove passkeys people already have."
                inputMode="numeric"
                inputClassName="max-w-32"
              />
            )}
          </form.AppField>
        </div>
      </SectionCard>
    );
  },
});

export const NoticeSection = withForm({
  ...systemConfigOptions,
  render: function Render({ form }) {
    return (
      <SectionCard title="Notice banner">
        <div className="space-y-4">
          <form.AppField name="config.NOTICE.ENABLED">
            {(f) => (
              <f.SwitchField
                className={ROW}
                label="Show a notice"
                hint="Appears at the top of the app for every logged-in user."
              />
            )}
          </form.AppField>
          <form.AppField
            name="config.NOTICE.MESSAGE"
            validators={{ onChange: zNoticeMessage }}
          >
            {(f) => (
              <f.TextareaField
                label="Message"
                rows={3}
                maxLength={500}
                placeholder="e.g. Scheduled maintenance tonight at 11 pm."
              />
            )}
          </form.AppField>
        </div>
      </SectionCard>
    );
  },
});

export const CurrencySection = withForm({
  ...systemConfigOptions,
  render: function Render({ form }) {
    return (
      <SectionCard title="Currency">
        <form.AppField name="fxFallback" validators={{ onChange: zFxFallback }}>
          {(f) => (
            <f.TextField
              label="Fallback USD → INR rate"
              hint="Rupees per dollar, used only when no live exchange rate can be fetched."
              inputMode="decimal"
              inputClassName="max-w-32"
            />
          )}
        </form.AppField>
      </SectionCard>
    );
  },
});

export const ScanSection = withForm({
  ...systemConfigOptions,
  render: function Render({ form }) {
    const configured = useReceiptConfig().data?.configured;
    return (
      <SectionCard title="Receipt scanning">
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            A camera button that reads a bill with Google Document AI and fills
            in the amount, date, note and category.{" "}
            {configured === false && (
              <span className="text-destructive">
                The server has no Google credentials (GOOGLE_* env), so nobody
                sees it whatever is picked here.
              </span>
            )}
          </p>
          <form.AppField name="config.SCAN.AVAILABILITY">
            {(f) => (
              <f.SegmentedField
                legend="Who can scan"
                showLegend
                className="w-auto"
                options={
                  [
                    { value: "off", label: "Nobody" },
                    { value: "admins", label: "Admins" },
                    { value: "everyone", label: "Everyone" },
                  ] as const
                }
              />
            )}
          </form.AppField>
          <form.AppField name="scanLimit" validators={{ onChange: zScanLimit }}>
            {(f) => (
              <f.TextField
                label="Scans per user per day"
                hint="Each scan is a paid Document AI call. 0 = no limit."
                inputMode="numeric"
                inputClassName="max-w-32"
              />
            )}
          </form.AppField>
        </div>
      </SectionCard>
    );
  },
});

export const ShortcutsSection = withForm({
  ...systemConfigOptions,
  render: function Render({ form }) {
    return (
      <SectionCard title="Keyboard shortcuts">
        <p className="mb-4 text-sm text-muted-foreground">
          The defaults for everyone. People can still change their own in
          Settings; theirs win over these.
        </p>
        <form.Field
          name="config.SHORTCUTS.DEFAULTS"
          validators={{
            onChange: ({ value }) =>
              Object.keys(shortcutProblems(resolveShortcuts(value, null)))
                .length
                ? "Fix the shortcuts marked in red to save."
                : undefined,
          }}
        >
          {(f) => (
            <ShortcutEditor
              value={resolveShortcuts(f.state.value, null)}
              base={DEFAULT_SHORTCUTS}
              onChange={f.handleChange}
            />
          )}
        </form.Field>
      </SectionCard>
    );
  },
});

export const ThemeSection = withForm({
  ...systemConfigOptions,
  render: function Render({ form }) {
    return (
      <SectionCard title="Theme">
        <p className="mb-4 text-sm text-muted-foreground">
          The colours everyone starts with, per mode. People can pick their own
          in Settings; theirs win over these. Text that would be unreadable
          can't be saved.
        </p>
        <form.Field
          name="config.THEME"
          validators={{
            onChange: ({ value }) =>
              hasErrors(themeReport(value, null))
                ? "Fix the colours marked in red to save."
                : undefined,
          }}
        >
          {(f) => (
            <ThemeEditor
              value={f.state.value}
              below={null}
              onChange={f.handleChange}
            />
          )}
        </form.Field>
      </SectionCard>
    );
  },
});
