import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { Alert, Linking, Share } from "react-native";

import { api, call } from "./api";
import { formatAmount } from "./format";
import { haptic } from "./haptics";
import { overlayPeople, useOutbox } from "./outbox";
import type { SplitMode } from "./split-answers";

/**
 * Split & share: same endpoints and query keys as the web
 * (`hooks/use-splits.ts`). Bills and payments go through the outbox, so
 * they work offline; people and groups need a connection.
 */

export type Relation = "friend" | "office" | "family" | "other";
export const RELATIONS: { value: Relation; label: string }[] = [
  { value: "friend", label: "Friend" },
  { value: "office", label: "Office" },
  { value: "family", label: "Family" },
  { value: "other", label: "Other" },
];

/** Letters typed before other users are searched (`GET /api/users/search`). */
export const USER_SEARCH_MIN = 4;

const searchUsers = (q: string) => call(api.users.search.get({ query: { q } }));
export type FoundUser = Awaited<ReturnType<typeof searchUsers>>[number];

/**
 * SpentOwl users whose username or name holds what was typed, or whose
 * email it is (≥ `USER_SEARCH_MIN` letters, a beat after typing stops).
 */
export function useUserSearch(text: string) {
  const [term, setTerm] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setTerm(text.trim().replace(/^@/, "")), 250);
    return () => clearTimeout(t);
  }, [text]);
  const on = term.length >= USER_SEARCH_MIN;
  const q = useQuery({
    queryKey: ["user-search", term.toLowerCase()],
    queryFn: () => searchUsers(term),
    enabled: on,
    staleTime: 30_000,
    placeholderData: keepPreviousData,
  });
  return {
    results: on ? (q.data ?? []) : [],
    searching: on && q.isFetching,
    /** Typed enough and the answer for it is in. */
    settled: on && !q.isFetching && !q.isPlaceholderData,
    tooShort: text.trim().replace(/^@/, "").length < USER_SEARCH_MIN,
    error: q.error,
  };
}

const fetchPeople = () => call(api.people.get());
export type Person = Awaited<ReturnType<typeof fetchPeople>>[number];

/** People with balances; queued payments already counted. */
export function usePeople() {
  const ops = useOutbox((s) => s.ops);
  const q = useQuery({ queryKey: ["people"], queryFn: fetchPeople });
  const data = useMemo(
    () => (q.data ? overlayPeople(q.data, ops) : q.data),
    [q.data, ops],
  );
  return { ...q, data };
}

export const usePerson = (id: number) =>
  useQuery({
    queryKey: ["people", id],
    queryFn: () => call(api.people({ id }).get()),
    enabled: id > 0,
  });
export type PersonDetail = NonNullable<ReturnType<typeof usePerson>["data"]>;
export type Activity = PersonDetail["activity"][number];

export const useSplitGroups = () =>
  useQuery({
    queryKey: ["split-groups"],
    queryFn: () => call(api["split-groups"].get()),
  });
export type SplitGroup = NonNullable<
  ReturnType<typeof useSplitGroups>["data"]
>[number];

export const useSplitGroup = (id: number) =>
  useQuery({
    queryKey: ["split-groups", id],
    queryFn: () => call(api["split-groups"]({ id }).get()),
    enabled: id > 0,
  });

export const useSplitSummary = () =>
  useQuery({
    queryKey: ["splits", "summary"],
    queryFn: () => call(api.splits.summary.get()),
  });

function useRefetchSplits() {
  const qc = useQueryClient();
  return () =>
    Promise.all(
      ["people", "split-groups", "splits", "chat"].map((k) =>
        qc.invalidateQueries({ queryKey: [k] }),
      ),
    );
}

const onError = (title: string) => (e: Error) => {
  haptic("error");
  Alert.alert(title, e.message);
};

export type PersonInput = {
  name: string;
  phone?: string | null;
  relation: Relation;
  /** Editing someone on SpentOwl only. */
  splitMode?: SplitMode;
};

export function useSavePerson() {
  const refetch = useRefetchSplits();
  return useMutation({
    mutationFn: ({ id, ...body }: PersonInput & { id?: number }) =>
      id ? call(api.people({ id }).patch(body)) : call(api.people.post(body)),
    onSuccess: () => {
      haptic("success");
      return refetch();
    },
    onError: onError("Couldn't save"),
  });
}

/** Adds someone on SpentOwl by their exact @username, with how the bills
 * they add are handled (left out: not chosen). */
export function useTagPerson() {
  const refetch = useRefetchSplits();
  return useMutation({
    mutationFn: (p: { username: string; splitMode?: SplitMode }) =>
      call(
        api.people.link.post({
          username: p.username.replace(/^@/, ""),
          splitMode: p.splitMode,
        }),
      ),
    onSuccess: () => {
      haptic("success");
      return refetch();
    },
    onError: onError("Couldn't add them"),
  });
}

export function useDeletePerson() {
  const refetch = useRefetchSplits();
  return useMutation({
    mutationFn: (id: number) => call(api.people({ id }).delete()),
    onSuccess: () => {
      haptic("success");
      return refetch();
    },
    onError: onError("Couldn't remove them"),
  });
}

/** Removes a payment the user recorded (needs a connection). */
export function useDeleteSettlement() {
  const refetch = useRefetchSplits();
  return useMutation({
    mutationFn: (id: number) => call(api.settlements({ id }).delete()),
    onSuccess: () => {
      haptic("success");
      return refetch();
    },
    onError: onError("Couldn't remove the payment"),
  });
}

/** "Owes you ₹500" / "You owe ₹200" / "Settled up". */
export function balanceText(net: number) {
  if (Math.abs(net) < 1) return "Settled up";
  return net > 0
    ? `Owes you ${formatAmount(net)}`
    : `You owe ${formatAmount(-net)}`;
}

/** "98765 43210" → "919876543210" for wa.me links (India by default). */
function waPhone(raw: string) {
  const d = raw.replace(/\D/g, "");
  if (d.length === 10) return `91${d}`;
  if (d.length === 11 && d.startsWith("0")) return `91${d.slice(1)}`;
  return d;
}

/** A friendly payment reminder: WhatsApp with a phone number, else the
 * share sheet. Same wording as the web's `reminderText`. */
export async function sendReminder(
  person: { name: string; phone?: string | null },
  amount: number,
  myName: string,
) {
  const text = `Hi ${person.name.split(" ")[0]}, just a friendly reminder: you owe me ${formatAmount(amount)} from our shared expenses. You can pay by UPI whenever convenient. Thanks! – ${myName.split(" ")[0]}`;
  haptic("tap");
  if (person.phone) {
    const url = `https://wa.me/${waPhone(person.phone)}?text=${encodeURIComponent(text)}`;
    if (await Linking.canOpenURL(url).catch(() => false)) {
      await Linking.openURL(url);
      return;
    }
  }
  await Share.share({ message: text });
}

/** The chat key for a person on SpentOwl (see chat-controller `keyFor`). */
export const chatKeyFor = (p: { linkedUserId: number | null }) =>
  p.linkedUserId ? `u${p.linkedUserId}` : null;
