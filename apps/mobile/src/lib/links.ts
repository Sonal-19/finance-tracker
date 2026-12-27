import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { Alert, Share } from "react-native";

import { copyText } from "@/lib/clipboard";

import { api, call } from "./api";
import { API_URL, SITE_URL } from "./config";
import { haptic } from "./haptics";
import { IOS } from "./platform";

export const LINK_BASE = __DEV__
  ? API_URL.replace(/:4300$/, ":3300")
  : SITE_URL;
export const bookLinkUrl = (token: string) => `${LINK_BASE}/s/${token}`;
export const personLinkUrl = (token: string) => `${LINK_BASE}/p/${token}`;

export const UPI_ID = /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z][a-zA-Z0-9]{1,63}$/;

const fetchBookLinks = () => call(api.shares.get({ query: {} }));
export type BookLink = Awaited<ReturnType<typeof fetchBookLinks>>[number];
const fetchPersonLinks = () => call(api["person-shares"].get({ query: {} }));
export type PersonLink = Awaited<ReturnType<typeof fetchPersonLinks>>[number];

export const useBookLinks = () =>
  useQuery({ queryKey: ["shares"], queryFn: fetchBookLinks });
export const usePersonLinks = () =>
  useQuery({ queryKey: ["person-shares"], queryFn: fetchPersonLinks });

export const useBookClaims = (bookId: number) =>
  useQuery({
    queryKey: ["shares", "claims", bookId],
    queryFn: () => call(api.shares.claims.get({ query: { bookId } })),
    enabled: bookId > 0,
  });
export const usePersonClaims = (personId: number) =>
  useQuery({
    queryKey: ["person-shares", "claims", personId],
    queryFn: () =>
      call(api["person-shares"].claims.get({ query: { personId } })),
    enabled: personId > 0,
  });

export type BookLinkInput = {
  title?: string | null;
  message?: string | null;
  fromDate?: string | null;
  toDate?: string | null;
  expiresOn?: string | null;
  password?: string | null;
  upiId?: string | null;
  payeeName?: string | null;
  attachments?: "shown" | "hidden";
};
export type PersonLinkInput = {
  message?: string | null;
  expiresOn?: string | null;
  password?: string | null;
  upiId?: string | null;
  payeeName?: string | null;
  participants?: "shown" | "hidden";
};

const failed = (title: string) => (e: Error) => {
  haptic("error");
  Alert.alert(title, e.message);
};

function useRefresh(keys: string[]) {
  const qc = useQueryClient();
  return () =>
    Promise.all(keys.map((k) => qc.invalidateQueries({ queryKey: [k] })));
}

export function useSaveBookLink() {
  const refresh = useRefresh(["shares", "books"]);
  return useMutation({
    mutationFn: ({
      id,
      bookId,
      ...body
    }: BookLinkInput & { id?: number; bookId: number }) =>
      id
        ? call(api.shares({ id }).patch(body))
        : call(api.shares.post({ bookId, ...body })),
    onSuccess: () => {
      haptic("success");
      void refresh();
    },
    onError: failed("Couldn't save the link"),
  });
}

export function useSavePersonLink() {
  const refresh = useRefresh(["person-shares", "people"]);
  return useMutation({
    mutationFn: ({
      id,
      personId,
      ...body
    }: PersonLinkInput & { id?: number; personId: number }) =>
      id
        ? call(api["person-shares"]({ id }).patch(body))
        : call(api["person-shares"].post({ personId, ...body })),
    onSuccess: () => {
      haptic("success");
      void refresh();
    },
    onError: failed("Couldn't save the link"),
  });
}

export function useDeleteLink(kind: "book" | "person") {
  const refresh = useRefresh(
    kind === "book" ? ["shares", "books"] : ["person-shares", "people"],
  );
  const m = useMutation({
    mutationFn: (id: number) =>
      kind === "book"
        ? call(api.shares({ id }).delete())
        : call(api["person-shares"]({ id }).delete()),
    onSuccess: () => {
      haptic("success");
      void refresh();
    },
    onError: failed("Couldn't delete the link"),
  });
  return (id: number) => {
    haptic("warning");
    Alert.alert(
      "Delete this link?",
      "It stops opening for everyone who has it. This can't be undone.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () => m.mutate(id),
        },
      ],
    );
  };
}

export function useAnswerClaim(kind: "book" | "person") {
  const refresh = useRefresh(
    kind === "book"
      ? ["shares", "books", "transactions", "reports", "accounts"]
      : ["person-shares", "people", "splits", "split-groups", "chat"],
  );
  return useMutation({
    mutationFn: ({
      id,
      answer,
    }: {
      id: number;
      answer: "confirm" | "dismiss";
    }) =>
      kind === "book"
        ? answer === "confirm"
          ? call(api.shares.claims({ id }).confirm.post({}))
          : call(api.shares.claims({ id }).dismiss.post())
        : answer === "confirm"
          ? call(api["person-shares"].claims({ id }).confirm.post())
          : call(api["person-shares"].claims({ id }).dismiss.post()),
    onSuccess: () => {
      haptic("success");
      void refresh();
    },
    onError: failed("Couldn't answer the report"),
  });
}

export function copyLink(url: string) {
  copyText(url);
  haptic("success");
}

export const shareLink = (url: string, message?: string | null) =>
  Share.share(
    IOS
      ? message
        ? { url, message }
        : { url }
      : { message: message ? `${message}\n${url}` : url },
  );

export function openLinkQr(
  link: {
    url: string;
    message: string | null;
    upiId: string | null;
    payeeName?: string | null;
  },
  profileUpi: string | null,
  due?: number | null,
) {
  const own = link.upiId?.trim();
  router.push({
    pathname: "/share-card",
    params: {
      link: link.url,
      upi: own || profileUpi || "",
      payee: (own && link.payeeName?.trim()) || "",
      message: link.message ?? "",
      amount: due && due > 0 ? String(due) : "",
    },
  });
}
