import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { api, call, callMsg } from "@/lib/api";
import { onError } from "@/lib/mutation-feedback";
import { qk } from "@/lib/query-keys";

/*
 * Continue with Apple / Google. The browser leaves for the provider's page
 * and comes back to /social with a one-time ticket; what it was for and the
 * key that makes the ticket usable wait in sessionStorage meanwhile.
 */

export type SocialProvider = "apple" | "google";
export const PROVIDER_NAMES: Record<SocialProvider, string> = {
  apple: "Apple",
  google: "Google",
};

/** Sign in or up, link in Settings, or confirm before deleting the account. */
export type SocialIntent = "sign-in" | "link" | "delete";
type Pending = { key: string; provider: SocialProvider; intent: SocialIntent };
export type SocialTicket = { ticket: string; key: string };

const STORE_KEY = "ft-social";

/** What the browser left for, once (null when it wasn't us). */
export function takePendingSocial(): Pending | null {
  try {
    const raw = sessionStorage.getItem(STORE_KEY);
    sessionStorage.removeItem(STORE_KEY);
    return raw ? (JSON.parse(raw) as Pending) : null;
  } catch {
    return null;
  }
}

export const cancelledToast = (provider: SocialProvider) =>
  toast.info(`${PROVIDER_NAMES[provider]} sign-in was cancelled.`);

/** Long enough for a finished sign-in to leave the page first. */
const BACK_GRACE_MS = 2500;

/**
 * Settles when the person is back on this page without having signed in.
 * Safari shows Apple's sheet over the page instead of leaving it, and says
 * nothing when it's cancelled: all we see is the window getting focus (or a
 * click) and the page still being here a moment later. Other browsers do leave,
 * and Back can restore this page from the back/forward cache, still waiting.
 */
function backWithoutSignIn() {
  return new Promise<void>((resolve) => {
    const listeners = new AbortController();
    const { signal } = listeners;
    let timer: number | undefined;
    const done = () => {
      window.clearTimeout(timer);
      listeners.abort();
      resolve();
    };
    const maybeBack = () => {
      timer ??= window.setTimeout(done, BACK_GRACE_MS);
    };
    // Looked away again, or leaving after all.
    const away = () => {
      window.clearTimeout(timer);
      timer = undefined;
    };
    window.addEventListener("focus", maybeBack, { signal });
    window.addEventListener("pointerdown", maybeBack, { signal });
    window.addEventListener("keydown", maybeBack, { signal });
    window.addEventListener("blur", away, { signal });
    window.addEventListener("pagehide", away, { signal });
    window.addEventListener("pageshow", (e) => e.persisted && done(), {
      signal,
    });
  });
}

/** Goes to the provider's page; the promise only settles if that fails or
 * the person comes back without signing in. */
export const useStartSocial = () =>
  useMutation({
    mutationFn: async (to: {
      provider: SocialProvider;
      intent: SocialIntent;
    }) => {
      const { url, key } = await call(
        api.auth.social.start.post({ provider: to.provider, client: "web" }),
      );
      sessionStorage.setItem(STORE_KEY, JSON.stringify({ ...to, key }));
      window.location.assign(url);
      // Stay "pending" until the page is gone. The stored key stays too, in
      // case the sign-in still finishes.
      await backWithoutSignIn();
      cancelledToast(to.provider);
    },
    onError,
  });

export const useSocialSignIn = () =>
  useMutation({
    mutationFn: (proof: SocialTicket) =>
      callMsg(api.auth.social["sign-in"].post(proof)),
  });

/** Links to the signed-in user (they may have signed in a moment ago). */
export function useLinkSocial() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (proof: SocialTicket) => callMsg(api.social.post(proof)),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.social.all }),
  });
}

export const useSocialAccounts = () =>
  useQuery({
    queryKey: qk.social.all,
    queryFn: () => call(api.social.get()),
  });

export function useUnlinkSocial() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (provider: SocialProvider) =>
      callMsg(api.social({ provider }).delete()),
    onSuccess: ({ message }) => {
      toast.success(message);
      qc.invalidateQueries({ queryKey: qk.social.all });
    },
    onError,
  });
}
