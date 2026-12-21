import { formOptions } from "@tanstack/react-form";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Mail,
  MailCheck,
  User,
} from "lucide-react";

import { zFullName } from "@/_definitions/auth.z";
import {
  matches,
  zEmail,
  zNewPassword,
  zOtp,
} from "@/_definitions/form-fields.z";
import { withForm } from "@/components/forms/app-form";
import { useUsernameValidators } from "@/components/forms/username-field";

import { DevOtpHint, PasswordStrength, ResendCode } from "./auth-bits";

export const registerOptions = formOptions({
  defaultValues: {
    name: "",
    username: "",
    email: "",
    password: "",
    confirm: "",
    /** Only used when the server requires an emailed code to sign up. */
    otp: "",
  },
});

const PRIMARY =
  "group relative h-11 w-full overflow-hidden bg-primary font-semibold text-primary-foreground shadow-lg shadow-primary/25 transition-all hover:bg-primary/95 hover:shadow-xl active:scale-[0.99]";

/** Step 1: who they are and a password. */
export const RegisterDetails = withForm({
  ...registerOptions,
  props: { otpRequired: false },
  render: function Render({ form, otpRequired }) {
    const usernameValidators = useUsernameValidators();
    return (
      <>
        <form.AppField name="name" validators={{ onBlur: zFullName }}>
          {(f) => (
            <f.TextField
              label="Full name"
              autoComplete="name"
              maxLength={80}
              placeholder="e.g. Sonal Verma"
              icon={<User />}
            />
          )}
        </form.AppField>
        <form.AppField name="username" validators={usernameValidators}>
          {(f) => <f.UsernameField />}
        </form.AppField>
        <form.AppField name="email" validators={{ onBlur: zEmail }}>
          {(f) => (
            <f.TextField
              label="Email address"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              icon={<Mail />}
            />
          )}
        </form.AppField>
        <div>
          <form.AppField name="password" validators={{ onBlur: zNewPassword }}>
            {(f) => (
              <f.PasswordField
                label="Create strong password"
                hint="Minimum 8 characters."
                autoComplete="new-password"
                placeholder="At least 8 characters"
              />
            )}
          </form.AppField>
          <form.Subscribe selector={(s) => s.values.password}>
            {(password) => <PasswordStrength password={password} />}
          </form.Subscribe>
        </div>
        <form.Subscribe
          selector={(s) =>
            !!s.values.confirm && s.values.confirm === s.values.password
          }
        >
          {(same) => (
            <form.AppField
              name="confirm"
              validators={{
                onChangeListenTo: ["password"],
                onChange: matches("password"),
              }}
            >
              {(f) => (
                <f.PasswordField
                  label="Confirm password"
                  autoComplete="new-password"
                  placeholder="Re-enter your password"
                  status={same && <CheckCircle2 className="text-income" />}
                />
              )}
            </form.AppField>
          )}
        </form.Subscribe>

        <form.AppForm>
          <form.Subscribe
            selector={(s) =>
              s.values.password.length >= 8 &&
              s.values.password === s.values.confirm
            }
          >
            {(ready) => (
              <form.SubmitButton
                size="lg"
                className={PRIMARY}
                disabled={!ready}
                pending={otpRequired ? "Sending code…" : "Creating account…"}
              >
                {otpRequired ? (
                  <span className="flex items-center gap-2">
                    <span>Continue to verification</span>
                    <ArrowRight className="size-4" />
                  </span>
                ) : (
                  <span className="flex items-center gap-2">
                    <Check className="size-4" />
                    <span>Create account</span>
                  </span>
                )}
              </form.SubmitButton>
            )}
          </form.Subscribe>
        </form.AppForm>
      </>
    );
  },
});

/** Step 2 (only while the server wants an emailed code): the code. */
export const RegisterVerify = withForm({
  ...registerOptions,
  props: {
    cooldown: 0,
    resending: false,
    onResend: () => {},
    onBack: () => {},
  },
  render: function Render({ form, cooldown, resending, onResend, onBack }) {
    return (
      <>
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-3.5" /> Edit details
          </button>
          <span className="text-[11px] font-semibold uppercase tracking-wider text-primary">
            Step 2 of 2
          </span>
        </div>

        <div className="flex items-start gap-3 rounded-xl border border-primary/20 bg-primary/5 p-3 text-xs dark:bg-primary/10">
          <MailCheck className="mt-0.5 size-4 shrink-0 text-primary" />
          <p className="leading-relaxed">
            6-digit code sent to{" "}
            <form.Subscribe selector={(s) => s.values.email}>
              {(email) => (
                <b className="break-all font-semibold text-foreground">
                  {email}
                </b>
              )}
            </form.Subscribe>
          </p>
        </div>

        <div className="space-y-1.5">
          <div className="flex justify-end">
            <ResendCode
              left={cooldown}
              disabled={resending}
              onResend={onResend}
            />
          </div>
          <form.AppField name="otp" validators={{ onSubmit: zOtp }}>
            {(f) => <f.OtpField label="Verification code" autoFocus />}
          </form.AppField>
        </div>

        <DevOtpHint onFill={() => form.setFieldValue("otp", "123456")} />

        <form.AppForm>
          <form.Subscribe selector={(s) => s.values.otp.length === 6}>
            {(ready) => (
              <form.SubmitButton
                size="lg"
                className="h-11 w-full bg-primary font-semibold text-primary-foreground"
                disabled={!ready}
                pending="Creating account…"
              >
                <span className="flex items-center gap-2">
                  <Check className="size-4" />
                  <span>Verify & create account</span>
                </span>
              </form.SubmitButton>
            )}
          </form.Subscribe>
        </form.AppForm>
      </>
    );
  },
});
