import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as WebBrowser from "expo-web-browser";
import { Alert } from "react-native";

import { FtSocial } from "../../modules/ft-native";
import { api, ApiError, call } from "./api";
import { useAuthConfig } from "./auth";
import { haptic } from "./haptics";
import { IOS } from "./platform";
import { useIsGuest } from "./session";

export type SocialProvider = "apple" | "google";
export const PROVIDER_NAMES: Record<SocialProvider, string> = {
  apple: "Apple",
  google: "Google",
};

/** What the API takes as proof of who someone is at Apple or Google. */
export type SocialProof = Parameters<
  (typeof api.auth.social)["sign-in"]["post"]
>[0];

/** Where Apple's page sends Android back to (swallowed by
 * `+native-intent.tsx`; the browser session reads it). */
const RETURN_URL = "financetracker://social-auth";

/** The providers this phone and the server both offer; the phone's own
 * maker first (App Review wants Apple no lower than the others on iPhone). */
export function useSocialProviders(): SocialProvider[] {
  const social = useAuthConfig().data?.social;
  if (!social || !FtSocial) return [];
  const google = social.google.enabled ? (["google"] as const) : [];
  // Android goes through Apple's web page, which needs the https site.
  const apple = (IOS ? social.apple.app : social.apple.web)
    ? (["apple"] as const)
    : [];
  return IOS ? [...apple, ...google] : [...google, ...apple];
}

/** Opens the provider's sheet. Null = the person closed it. */
export async function proveWith(
  provider: SocialProvider,
): Promise<SocialProof | null> {
  if (!FtSocial) throw new ApiError("Update SpentOwl to use this", 0);
  if (provider === "apple" && !IOS) return appleOnTheWeb();
  const config = await call(api.auth.config.get());
  const { nonce } = await call(api.auth.social.nonce.post());
  const { webClientId, iosClientId } = config.social.google;
  const token =
    provider === "apple"
      ? await FtSocial.appleSignIn(nonce)
      : await FtSocial.googleSignIn(IOS ? iosClientId : webClientId, nonce);
  return token && { provider, nonce, ...token };
}

/** Apple has no Android sheet: its page in a browser tab over the app. */
async function appleOnTheWeb(): Promise<SocialProof | null> {
  const { url, key } = await call(
    api.auth.social.start.post({ provider: "apple", client: "app" }),
  );
  const res = await WebBrowser.openAuthSessionAsync(url, RETURN_URL);
  if (res.type !== "success") return null;
  const back = new URLSearchParams(res.url.split("?")[1] ?? "");
  const ticket = back.get("ticket");
  if (ticket) return { ticket, key };
  if (back.get("error") === "cancelled") return null;
  throw new ApiError("Apple couldn't sign you in. Try again", 0);
}

/** Signed in or up (`token`), or the email has an account to link first. */
export async function socialSignIn(provider: SocialProvider) {
  const proof = await proveWith(provider);
  if (!proof) return null;
  const res = await call(api.auth.social["sign-in"].post(proof));
  if (res.status === "needs_link")
    return {
      status: res.status,
      provider,
      email: res.email,
      proof: { ticket: res.ticket, key: res.key },
    };
  if (!res.user.token) throw new ApiError("The server sent no session", 0);
  return {
    status: res.status,
    token: res.user.token,
    isNew: res.status === "created",
  };
}

/** Links right after a password sign-in, before the app has its token. */
export const linkWith = (token: string, proof: SocialProof) =>
  call(
    api.social.post(proof, { headers: { authorization: `Bearer ${token}` } }),
  );

const SOCIAL_KEY = ["social"];
const fetchLinks = () => call(api.social.get());

/** Settings: the linked accounts, with link / unlink. */
export function useSocialAccounts() {
  const guest = useIsGuest();
  const qc = useQueryClient();
  const links = useQuery({
    queryKey: SOCIAL_KEY,
    queryFn: fetchLinks,
    enabled: !guest,
  });
  const done = {
    onSuccess: (changed: boolean) => {
      if (!changed) return;
      haptic("success");
      void qc.invalidateQueries({ queryKey: SOCIAL_KEY });
    },
    onError: (e: Error) => {
      haptic("error");
      Alert.alert("That didn't work", e.message);
    },
  };
  const link = useMutation({
    mutationFn: async (provider: SocialProvider) => {
      const proof = await proveWith(provider);
      if (!proof) return false;
      await call(api.social.post(proof));
      return true;
    },
    ...done,
  });
  const unlink = useMutation({
    mutationFn: async (provider: SocialProvider) => {
      await call(api.social({ provider }).delete());
      return true;
    },
    ...done,
  });
  return { links, link, unlink };
}

/** Confirms it's them with a linked account (no password to ask for). Null
 * = they closed the sheet. */
export async function confirmWithSocial() {
  const linked = (await fetchLinks()).map((l) => l.provider);
  const own = IOS ? "apple" : "google";
  const provider = linked.includes(own) ? own : linked[0];
  if (!provider) throw new ApiError("Set a password first", 0);
  return proveWith(provider);
}
