import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, Link2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { LoginForm } from "@/components/auth/login-form";
import { ProviderLogo } from "@/components/auth/social-buttons";
import { Logo } from "@/components/common/logo";
import { OwlLoader } from "@/components/common/states";
import { Button } from "@/components/ui/button";
import { useDeleteAccount } from "@/hooks/use-profile";
import {
  cancelledToast,
  PROVIDER_NAMES,
  type SocialProvider,
  type SocialTicket,
  takePendingSocial,
  useLinkSocial,
  useSocialSignIn,
} from "@/hooks/use-social";
import { savedToast } from "@/lib/mutation-feedback";

import { useOnAuthed } from "./auth-bits";

type State =
  | { step: "working" }
  | { step: "error"; message: string; back: "/" | "/settings" }
  /** The email already has an account: sign in to it once, then link. */
  | { step: "needs-link"; provider: SocialProvider; email: string }
  | { step: "confirm-delete"; provider: SocialProvider };

const messageOf = (e: unknown) =>
  e instanceof Error ? e.message : "Something went wrong. Try again.";

/** Where Apple and Google bring people back (`/social#ticket=…`): finishes
 * the sign-in, the link or the account deletion they left for. */
export function SocialReturn() {
  const navigate = useNavigate();
  const onAuthed = useOnAuthed();
  const signIn = useSocialSignIn();
  const link = useLinkSocial();
  const del = useDeleteAccount();
  const [state, setState] = useState<State>({ step: "working" });
  const proof = useRef<SocialTicket | null>(null);
  /** Once, on arrival: a ticket works only once. */
  const started = useRef(false);

  const finish = async () => {
    const params = new URLSearchParams(window.location.hash.slice(1));
    // Out of the address bar and the history.
    window.history.replaceState(window.history.state, "", "/social");
    const pending = takePendingSocial();
    const back = pending && pending.intent !== "sign-in" ? "/settings" : "/";
    const ticket = params.get("ticket");
    if (params.get("error") === "cancelled") {
      if (pending) cancelledToast(pending.provider);
      return void navigate({ to: back, replace: true });
    }
    if (!pending || !ticket)
      return setState({
        step: "error",
        back,
        message:
          params.get("error") === "failed"
            ? `${pending ? PROVIDER_NAMES[pending.provider] : "The sign-in"} didn't go through. Try again.`
            : "That took too long, or was opened in another tab. Try again.",
      });
    const { provider, intent, key } = pending;
    proof.current = { ticket, key };
    if (intent === "delete")
      return setState({ step: "confirm-delete", provider });
    try {
      if (intent === "link") {
        const { message } = await link.mutateAsync(proof.current);
        savedToast(message);
        return void navigate({ to: "/settings", replace: true });
      }
      const { data, message } = await signIn.mutateAsync(proof.current);
      if (data.status !== "needs_link") return onAuthed(data.user, message);
      proof.current = { ticket: data.ticket, key: data.key };
      setState({ step: "needs-link", provider, email: data.email });
    } catch (e) {
      setState({ step: "error", back, message: messageOf(e) });
    }
  };

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void finish();
  });

  const name = "provider" in state ? PROVIDER_NAMES[state.provider] : "";
  return (
    <div className="grid min-h-dvh place-items-center bg-[radial-gradient(60%_50%_at_50%_0%,color-mix(in_oklab,var(--primary)_14%,transparent),transparent)] px-4 py-10">
      {state.step === "working" ? (
        <OwlLoader className="size-20" />
      ) : (
        <div className="w-full max-w-md space-y-6">
          <Link to="/" className="flex justify-center">
            <Logo />
          </Link>
          <div className="rounded-3xl border bg-card p-5 shadow-xl shadow-black/5 sm:p-7">
            <span className="grid size-12 place-items-center rounded-2xl bg-accent text-accent-foreground">
              {"provider" in state ? (
                <ProviderLogo provider={state.provider} className="size-6" />
              ) : (
                <Link2 className="size-6" />
              )}
            </span>
            {state.step === "error" && (
              <>
                <h1 className="mt-4 text-xl font-bold">That didn't work</h1>
                <p className="mt-1 mb-5 text-sm text-muted-foreground">
                  {state.message}
                </p>
                <Button asChild size="lg" className="w-full">
                  <Link to={state.back} replace>
                    {state.back === "/" ? "Back to log in" : "Back to Settings"}
                  </Link>
                </Button>
              </>
            )}
            {state.step === "needs-link" && (
              <>
                <h1 className="mt-4 text-xl font-bold">
                  You already have an account
                </h1>
                <p className="mt-1 mb-5 text-sm text-muted-foreground">
                  <b className="break-all text-foreground">{state.email}</b> has
                  a SpentOwl account. Log in to it once and {name} is linked, so
                  next time you can continue with {name}.
                </p>
                <LoginForm
                  initialEmail={state.email}
                  onAuthed={async (user, message) => {
                    try {
                      if (proof.current) {
                        const res = await link.mutateAsync(proof.current);
                        return onAuthed(user, res.message);
                      }
                    } catch (e) {
                      // Signed in all the same; they can link in Settings.
                      toast.error(messageOf(e));
                    }
                    onAuthed(user, message);
                  }}
                />
              </>
            )}
            {state.step === "confirm-delete" && (
              <>
                <h1 className="mt-4 text-xl font-bold">
                  Delete account permanently?
                </h1>
                <p className="mt-1 mb-5 text-sm text-muted-foreground">
                  Thanks, {name} confirmed it's you. All your data will be
                  erased. This cannot be undone.
                </p>
                <div className="space-y-2">
                  <Button
                    variant="destructive"
                    size="lg"
                    className="w-full"
                    disabled={del.isPending}
                    onClick={() => {
                      if (proof.current)
                        del.mutate(
                          { social: proof.current },
                          {
                            // The ticket is used up either way.
                            onError: (e) =>
                              setState({
                                step: "error",
                                back: "/settings",
                                message: messageOf(e),
                              }),
                          },
                        );
                    }}
                  >
                    {del.isPending ? "Deleting…" : "Delete my account"}
                  </Button>
                  <Button asChild variant="ghost" size="lg" className="w-full">
                    <Link to="/settings" replace>
                      Keep my account
                    </Link>
                  </Button>
                </div>
              </>
            )}
          </div>
          {state.step === "needs-link" && (
            <Link
              to="/"
              className="flex items-center justify-center gap-1 text-sm text-muted-foreground hover:text-foreground"
            >
              <ArrowLeft className="size-4" /> Not now
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
