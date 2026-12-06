import { useMutation } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import {
  matches,
  zEmail,
  zNewPassword,
  zOtp,
} from "@/_definitions/form-fields.z";
import { useAppForm } from "@/components/forms/app-form";
import { api, callMsg } from "@/lib/api";
import { DevOtpHint, ResendCode, useCountdown } from "./auth-bits";

export type ResetStep = "email" | "reset";

/** Email → emailed code + new password. `step` lives in the page, which
 * words its header by it. */
export function ForgotPasswordForm({
  initialEmail,
  step,
  onStep,
}: {
  initialEmail: string;
  step: ResetStep;
  onStep: (step: ResetStep, email: string) => void;
}) {
  const navigate = useNavigate();
  const [cooldown, setCooldown] = useCountdown();

  const send = useMutation({
    mutationFn: (email: string) =>
      callMsg(api.auth.password.forgot.post({ email })),
    onSuccess: ({ message }, email) => {
      toast.success(message);
      onStep("reset", email);
      setCooldown(60);
    },
    onError: (e) => toast.error(e.message),
  });
  const reset = useMutation({
    mutationFn: (body: { email: string; otp: string; password: string }) =>
      callMsg(api.auth.password.reset.post(body)),
    onSuccess: ({ message }) => {
      toast.success(message);
      navigate({ to: "/", replace: true });
    },
    onError: (e) => toast.error(e.message),
  });

  const form = useAppForm({
    defaultValues: { email: initialEmail, otp: "", password: "", confirm: "" },
    onSubmit: async ({ value: { email, otp, password } }) => {
      const done =
        step === "email"
          ? send.mutateAsync(email)
          : reset.mutateAsync({ email, otp, password });
      await done.catch(() => {});
    },
  });

  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        form.handleSubmit();
      }}
    >
      {step === "email" ? (
        <>
          <form.AppField name="email" validators={{ onSubmit: zEmail }}>
            {(f) => (
              <f.TextField
                label="Email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
              />
            )}
          </form.AppField>
          <form.AppForm>
            <form.SubmitButton size="lg" className="w-full" pending="Sending…">
              Send reset code
            </form.SubmitButton>
          </form.AppForm>
        </>
      ) : (
        <>
          <form.AppField name="otp" validators={{ onSubmit: zOtp }}>
            {(f) => <f.OtpField label="Code from the email" autoFocus />}
          </form.AppField>
          <DevOtpHint onFill={() => form.setFieldValue("otp", "123456")} />
          <div className="text-center text-sm">
            <ResendCode
              left={cooldown}
              disabled={send.isPending}
              className="font-medium text-primary hover:underline"
              onResend={() => send.mutate(form.state.values.email)}
            />
          </div>
          <form.AppField name="password" validators={{ onBlur: zNewPassword }}>
            {(f) => (
              <f.PasswordField
                label="New password"
                hint="At least 8 characters."
                autoComplete="new-password"
              />
            )}
          </form.AppField>
          <form.AppField
            name="confirm"
            validators={{
              onChangeListenTo: ["password"],
              onChange: matches("password"),
            }}
          >
            {(f) => (
              <f.PasswordField
                label="Confirm new password"
                autoComplete="new-password"
              />
            )}
          </form.AppField>
          <form.AppForm>
            <form.Subscribe
              selector={(s) =>
                s.values.otp.length === 6 && s.values.password.length >= 8
              }
            >
              {(ready) => (
                <form.SubmitButton
                  size="lg"
                  className="w-full"
                  disabled={!ready}
                  pending="Updating…"
                >
                  Update password
                </form.SubmitButton>
              )}
            </form.Subscribe>
          </form.AppForm>
        </>
      )}
    </form>
  );
}
