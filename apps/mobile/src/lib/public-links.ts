import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert } from "react-native";

import { api, call } from "./api";
import { haptic } from "./haptics";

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

export const bookFileUrl = (base: string, token: string, id: number) =>
  `${base}/api/public/shares/${token}/attachments/${id}/file`;
