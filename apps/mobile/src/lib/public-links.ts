import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert } from "react-native";

import { api, call } from "./api";
import { haptic } from "./haptics";

/**
 * Someone's public link opened in the app: a book (`/s/<token>`) or what
 * they split with one person (`/p/<token>`). Same endpoints as the web's
 * public pages; no account needed. `https://spentowl.com/s/…` and `/p/…`
 * open here when the app is installed (universal links / Android app
 * links: `applinks` in app.json + `.well-known` on the web).
 *
 * A password-protected link is unlocked with an httpOnly cookie, which
 * React Native's networking keeps like a browser does.
 */
const keys = {
  book: (token: string) => ["public-link", "book", token] as const,
  person: (token: string) => ["public-link", "person", token] as const,
};

const sent = (owner: string) => {
  haptic("success");
  Alert.alert(
    "Sent",
    `${owner} gets a note. This page updates once they confirm it.`,
  );
};
const failed = (title: string) => (e: Error) => {
  haptic("error");
  Alert.alert(title, e.message);
};

/* ---------- book links (/s/<token>) ---------- */

export const usePublicBook = (token: string) =>
  useQuery({
    queryKey: keys.book(token),
    queryFn: () => call(api.public.shares({ token }).get()),
    retry: false,
  });

export type PublicBook = Extract<
  NonNullable<ReturnType<typeof usePublicBook>["data"]>,
  { locked: false }
>;

export function useUnlockBook(token: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (password: string) =>
      call(api.public.shares({ token }).unlock.post({ password })),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.book(token) }),
  });
}

/** "I've paid": the owner confirms before anything is booked. */
export function useReportPayment(token: string, owner: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: {
      amount: number;
      payerName: string | null;
      reference: string | null;
    }) => call(api.public.shares({ token }).claims.post(body)),
    onSuccess: () => {
      sent(owner);
      return qc.invalidateQueries({ queryKey: keys.book(token) });
    },
    onError: failed("Couldn't send"),
  });
}

/* ---------- person links (/p/<token>) ---------- */

export const usePublicPerson = (token: string) =>
  useQuery({
    queryKey: keys.person(token),
    queryFn: () => call(api.public["person-shares"]({ token }).get()),
    retry: false,
  });

export type PublicPerson = Extract<
  NonNullable<ReturnType<typeof usePublicPerson>["data"]>,
  { locked: false }
>;

export function useUnlockPerson(token: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (password: string) =>
      call(api.public["person-shares"]({ token }).unlock.post({ password })),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.person(token) }),
  });
}

/** "I've paid you back" on a person link. */
export function useReportSettlement(token: string, owner: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: {
      amount: number;
      reference: string | null;
      note: string | null;
    }) => call(api.public["person-shares"]({ token }).claims.post(body)),
    onSuccess: () => {
      sent(owner);
      return qc.invalidateQueries({ queryKey: keys.person(token) });
    },
    onError: failed("Couldn't send"),
  });
}

/** Where a link's files are served (they check the token and unlock cookie). */
export const bookFileUrl = (base: string, token: string, id: number) =>
  `${base}/api/public/shares/${token}/attachments/${id}/file`;
