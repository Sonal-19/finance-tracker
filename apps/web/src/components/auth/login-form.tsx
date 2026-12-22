import { Link } from "@tanstack/react-router";
import { ArrowRight, Fingerprint, Loader2, Mail, Zap } from "lucide-react";
import { toast } from "sonner";

import { toLoginId, zLoginId, zLoginPassword } from "@/_definitions/auth.z";
import { useAppForm } from "@/components/forms/app-form";
import { Button } from "@/components/ui/button";
import { useLogin } from "@/hooks/use-auth-actions";
import {
  isPasskeySupported,
  usePasskeyLogin,
  usePublicConfig,
} from "@/hooks/use-passkeys";

import { IS_DEV, useOnAuthed } from "./auth-bits";

const PRIMARY =
  "group relative h-11 w-full overflow-hidden bg-primary font-semibold text-primary-foreground shadow-lg shadow-primary/25 transition-all hover:bg-primary/95 hover:shadow-xl hover:shadow-primary/30 active:scale-[0.99]";

/** `initialEmail` / `onAuthed`: when it signs in to link Apple or Google
 * (`social-return.tsx`) rather than to go straight to the app. */
export function LoginForm({
  initialEmail = "",
  onAuthed: then,
}: {
  initialEmail?: string;
  onAuthed?: ReturnType<typeof useOnAuthed>;
} = {}) {
  const goHome = useOnAuthed();
  const onAuthed = then ?? goHome;
  const login = useLogin(({ data, message }) => onAuthed(data, message));

  const form = useAppForm({
    defaultValues: { email: initialEmail, password: "" },
    onSubmit: async ({ value }) => {
      await login
        .mutateAsync({
          email: toLoginId(value.email),
          password: value.password,
        })
        .catch(() => {});
    },
  });

  const { data: config } = usePublicConfig();
  const passkeyLogin = usePasskeyLogin();
  const showPasskey = !!config?.passkeyLoginEnabled && isPasskeySupported();

  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        form.handleSubmit();
      }}
    >
      <form.AppField name="email" validators={{ onSubmit: zLoginId }}>
        {(f) => (
          <f.TextField
            label="Email or username"
            autoComplete="username"
            autoCapitalize="none"
            placeholder="you@example.com or username"
            icon={<Mail />}
          />
        )}
      </form.AppField>
      <form.AppField name="password" validators={{ onSubmit: zLoginPassword }}>
        {(f) => (
          <f.PasswordField
            label="Password"
            autoComplete="current-password"
            placeholder="Enter your password"
          />
        )}
      </form.AppField>

      <div className="flex items-center justify-between text-xs">
        <span className="text-muted-foreground">Session stays active</span>
        <form.Subscribe selector={(s) => s.values.email}>
          {(email) => (
            <Link
              to="/forgot-password"
              search={{ email: email || undefined }}
              className="font-medium text-primary transition-colors hover:text-primary/80 hover:underline"
            >
              Forgot password?
            </Link>
          )}
        </form.Subscribe>
      </div>

      <form.AppForm>
        <form.SubmitButton
          size="lg"
          className={PRIMARY}
          pending="Authenticating…"
        >
          <span className="flex items-center gap-2">
            <span>Log in to your account</span>
            <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
          </span>
        </form.SubmitButton>
      </form.AppForm>

      {showPasskey && (
        <>
          <div className="flex items-center gap-3 text-xs text-muted-foreground">
            <span className="h-px flex-1 bg-border" />
            or
            <span className="h-px flex-1 bg-border" />
          </div>
          <Button
            type="button"
            variant="outline"
            size="lg"
            className="h-11 w-full font-semibold"
            disabled={passkeyLogin.isPending}
            onClick={() =>
              passkeyLogin.mutate(undefined, {
                onSuccess: ({ data, message }) => onAuthed(data, message),
              })
            }
          >
            {passkeyLogin.isPending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Fingerprint className="size-4" />
            )}
            Sign in with passkey
          </Button>
        </>
      )}

      {IS_DEV && (
        <button
          type="button"
          onClick={() => {
            form.setFieldValue("email", "demo@finance.local");
            form.setFieldValue("password", "Demo@1234");
            toast.info("Demo credentials loaded! Click Log In.");
          }}
          className="flex gap-1.5 rounded-lg border border-dashed border-primary/30 bg-primary/5 px-4 py-2 text-xs font-medium text-primary transition-colors hover:border-primary/50 hover:bg-primary/10 sm:items-center sm:justify-center"
        >
          <Zap className="size-3.5" />
          <span>Quick fill demo credentials</span>
        </button>
      )}
    </form>
  );
}
