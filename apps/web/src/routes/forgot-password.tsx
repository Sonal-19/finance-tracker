import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, KeyRound } from "lucide-react";
import { useState } from "react";

import {
  ForgotPasswordForm,
  type ResetStep,
} from "@/components/auth/forgot-password-form";
import { Logo } from "@/components/common/logo";

export const Route = createFileRoute("/forgot-password")({
  validateSearch: (s: Record<string, unknown>): { email?: string } => ({
    email: typeof s.email === "string" ? s.email : undefined,
  }),
  component: ForgotPassword,
});

function ForgotPassword() {
  const search = Route.useSearch();
  const [step, setStep] = useState<ResetStep>("email");
  const [email, setEmail] = useState(search.email ?? "");

  return (
    <div className="pt-safe grid min-h-dvh place-items-center bg-[radial-gradient(60%_50%_at_50%_0%,color-mix(in_oklab,var(--primary)_14%,transparent),transparent)] px-4 py-10">
      <div className="w-full max-w-md space-y-6">
        <Link to="/" className="flex justify-center">
          <Logo />
        </Link>
        <div className="rounded-3xl border bg-card p-5 shadow-xl shadow-black/5 sm:p-7">
          <span className="grid size-12 place-items-center rounded-2xl bg-accent text-accent-foreground">
            <KeyRound className="size-6" />
          </span>
          <h1 className="mt-4 text-xl font-bold">Reset your password</h1>
          <p className="mt-1 mb-5 text-sm text-muted-foreground">
            {step === "email"
              ? "Enter your account email and we'll send you a 6-digit code."
              : `Enter the code sent to ${email} and choose a new password.`}
          </p>

          <ForgotPasswordForm
            initialEmail={search.email ?? ""}
            step={step}
            onStep={(next, sentTo) => {
              setEmail(sentTo);
              setStep(next);
            }}
          />
        </div>
        <Link
          to="/"
          className="flex items-center justify-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" /> Back to log in
        </Link>
      </div>
    </div>
  );
}
