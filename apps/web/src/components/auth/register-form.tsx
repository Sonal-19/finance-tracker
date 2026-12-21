import { Lock } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { useAppForm } from "@/components/forms/app-form";
import { useRegister, useSendRegisterOtp } from "@/hooks/use-auth-actions";
import { usePublicConfig } from "@/hooks/use-passkeys";

import { useCountdown, useOnAuthed } from "./auth-bits";
import {
  RegisterDetails,
  registerOptions,
  RegisterVerify,
} from "./register-steps";

/** Sign-up: details, then (when the server asks) the emailed code. One form
 * keeps the values across both steps. */
export function RegisterForm() {
  const [step, setStep] = useState<"details" | "verify">("details");
  const [cooldown, setCooldown] = useCountdown();
  const onAuthed = useOnAuthed();
  const { data: config } = usePublicConfig();
  const otpRequired = !!config?.registrationOtpRequired;

  const register = useRegister(({ data, message }) => onAuthed(data, message));
  const sendOtp = useSendRegisterOtp(({ message }) => {
    toast.success(message);
    setStep("verify");
    setCooldown(60);
  });

  const form = useAppForm({
    ...registerOptions,
    onSubmit: async ({ value }) => {
      const { name, username, email, password, otp } = value;
      const done =
        otpRequired && step === "details"
          ? sendOtp.mutateAsync({ email, username })
          : register.mutateAsync({
              name,
              username,
              email,
              password,
              ...(otpRequired && { otp }),
            });
      await done.catch(() => {});
    },
  });

  if (config && !config.registrationEnabled) {
    return (
      <div className="flex items-start gap-3 rounded-xl border bg-muted/60 p-4 text-sm">
        <Lock className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
        <p>
          New sign-ups are closed right now. If you already have an account, log
          in instead.
        </p>
      </div>
    );
  }

  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        form.handleSubmit();
      }}
    >
      {otpRequired && step === "verify" ? (
        <RegisterVerify
          form={form}
          cooldown={cooldown}
          resending={sendOtp.isPending}
          onResend={() => {
            const { email, username } = form.state.values;
            sendOtp.mutate({ email, username });
          }}
          onBack={() => setStep("details")}
        />
      ) : (
        <RegisterDetails form={form} otpRequired={otpRequired} />
      )}
    </form>
  );
}
