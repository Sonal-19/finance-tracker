import { Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { usePublicConfig } from "@/hooks/use-passkeys";
import {
  PROVIDER_NAMES,
  type SocialProvider,
  useStartSocial,
} from "@/hooks/use-social";

/** The providers' own marks. Google's keeps its four brand colours on every
 * theme (its branding rules); Apple's takes the text colour. */
export function ProviderLogo({
  provider,
  className = "size-4.5",
}: {
  provider: SocialProvider;
  className?: string;
}) {
  return provider === "apple" ? (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        fill="currentColor"
        d="M17.05 20.28c-.98.95-2.05.8-3.08.35-1.09-.46-2.09-.48-3.24 0-1.44.62-2.2.44-3.06-.35C2.79 15.25 3.51 7.59 9.05 7.31c1.35.07 2.29.74 3.08.8 1.18-.24 2.31-.93 3.57-.84 1.51.12 2.65.72 3.4 1.8-3.12 1.87-2.38 5.98.48 7.13-.57 1.5-1.31 2.99-2.54 4.09zM12.03 7.25c-.15-2.23 1.66-4.07 3.74-4.25.29 2.58-2.34 4.5-3.74 4.25z"
      />
    </svg>
  ) : (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47a5.53 5.53 0 0 1-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09A12 12 0 0 0 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29A7.2 7.2 0 0 1 4.89 12c0-.8.14-1.57.38-2.29V6.62H1.29a12 12 0 0 0 0 10.76l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.29 6.62l3.98 3.09C6.22 6.86 8.87 4.75 12 4.75z"
      />
    </svg>
  );
}

const onApple = () => /Mac|iPhone|iPad|iPod/.test(navigator.userAgent);

/** Which providers this site offers, the likelier one first. */
export function useSocialProviders(): SocialProvider[] {
  const { data } = usePublicConfig();
  const on: SocialProvider[] = [];
  if (data?.social?.google.enabled) on.push("google");
  if (data?.social?.apple.web) on[onApple() ? "unshift" : "push"]("apple");
  return on;
}

/** "Continue with Apple / Google" above the log-in and sign-up forms: both
 * sign in, or make the account when there is none. */
export function SocialButtons() {
  const providers = useSocialProviders();
  const start = useStartSocial();
  if (!providers.length) return null;
  return (
    <div className="mb-5 space-y-3">
      {providers.map((provider) => (
        <Button
          key={provider}
          type="button"
          variant="outline"
          size="lg"
          className="h-11 w-full font-semibold"
          disabled={start.isPending}
          onClick={() => start.mutate({ provider, intent: "sign-in" })}
        >
          {start.isPending && start.variables.provider === provider ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <ProviderLogo provider={provider} />
          )}
          Continue with {PROVIDER_NAMES[provider]}
        </Button>
      ))}
      <div className="flex items-center gap-3 text-xs text-muted-foreground">
        <span className="h-px flex-1 bg-border" />
        or use your email
        <span className="h-px flex-1 bg-border" />
      </div>
    </div>
  );
}
