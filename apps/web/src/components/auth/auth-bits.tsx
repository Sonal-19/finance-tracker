import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { KeyRound } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { homeFor } from "@/components/app/nav-items";
import { qk } from "@/lib/query-keys";
import { useAuthStore } from "@/stores/auth-store";

export const IS_DEV = import.meta.env.DEV;

/** The dev OTP (`123456`, accepted outside production) with an auto-fill. */
export function DevOtpHint({ onFill }: { onFill?: () => void }) {
  if (!IS_DEV) return null;
  return (
    <div className="flex items-center justify-between rounded-lg border border-primary/20 bg-primary/10 px-3 py-2 text-xs text-primary dark:bg-primary/15">
      <span className="flex items-center gap-1.5 font-medium">
        <KeyRound className="size-3.5" />
        Dev code: <b className="font-mono tracking-widest">123456</b>
      </span>
      {onFill && (
        <button
          type="button"
          onClick={onFill}
          className="rounded bg-primary px-2 py-0.5 text-[11px] font-semibold text-primary-foreground shadow-sm hover:opacity-90 active:scale-95"
        >
          Auto-fill
        </button>
      )}
    </div>
  );
}

/** Seconds left before "Resend" is allowed again. */
export function useCountdown() {
  const [left, setLeft] = useState(0);
  useEffect(() => {
    if (left <= 0) return;
    const t = setTimeout(() => setLeft((l) => l - 1), 1000);
    return () => clearTimeout(t);
  }, [left]);
  return [left, setLeft] as const;
}

/** "Resend code in Ns", or the button once the wait is over. */
export function ResendCode({
  left,
  onResend,
  disabled,
  className = "text-xs font-semibold text-primary hover:underline",
}: {
  left: number;
  onResend: () => void;
  disabled?: boolean;
  className?: string;
}) {
  return left > 0 ? (
    <span className="text-xs text-muted-foreground">
      Resend code in {left}s
    </span>
  ) : (
    <button
      type="button"
      className={className}
      disabled={disabled}
      onClick={onResend}
    >
      Resend code
    </button>
  );
}

/** Stores the signed-in user, toasts and goes to their home screen. */
export function useOnAuthed() {
  const qc = useQueryClient();
  const setUser = useAuthStore((s) => s.setUser);
  const navigate = useNavigate();
  return (user: Parameters<typeof setUser>[0], message: string) => {
    setUser(user);
    qc.setQueryData(qk.auth.me, user);
    toast.success(message);
    navigate({ to: homeFor(user), replace: true });
  };
}

const STRENGTH_BARS = ["bg-expense", "bg-warning", "bg-primary", "bg-income"];

/** 0–4: length 8+, a capital, a digit, a symbol. */
function strength(password: string) {
  return [
    password.length >= 8,
    /[A-Z]/.test(password),
    /[0-9]/.test(password),
    /[^A-Za-z0-9]/.test(password),
  ].filter(Boolean).length;
}

export function PasswordStrength({ password }: { password: string }) {
  if (!password) return null;
  const score = strength(password);
  return (
    <div className="mt-2 space-y-1">
      <div className="flex h-1.5 gap-1 overflow-hidden rounded-full bg-muted">
        {STRENGTH_BARS.map((bg, i) => (
          <div
            key={bg}
            className={`h-full transition-all duration-300 ${score > i ? `w-1/4 ${bg}` : "w-0"}`}
          />
        ))}
      </div>
      <div className="flex justify-between text-[11px] text-muted-foreground">
        <span>
          {score < 2
            ? "Weak password"
            : score < 4
              ? "Good password"
              : "Strong password"}
        </span>
        <span>{password.length >= 8 ? "✓ 8+ chars" : "Need 8+ chars"}</span>
      </div>
    </div>
  );
}
