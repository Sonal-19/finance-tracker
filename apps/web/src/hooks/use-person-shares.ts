import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { api, call, callMsg } from "@/lib/api";
import { onError } from "@/lib/mutation-feedback";
import { invalidate, qk } from "@/lib/query-keys";

/* ---------- the owner's side ---------- */

const personSharesQuery = (personId: number) => ({
  queryKey: qk.personShares.of(personId),
  queryFn: () => call(api["person-shares"].get({ query: { personId } })),
});

/** One person's public links, newest first. */
export const usePersonShares = (personId: number) =>
  useQuery(personSharesQuery(personId));

/** Loads a person's links ahead of a tap that may need them (Remind from
 * a list), so the share sheet opens inside the tap. */
export function usePrefetchPersonShares() {
  const qc = useQueryClient();
  return (personId: number) =>
    void qc.prefetchQuery({
      ...personSharesQuery(personId),
      staleTime: 60_000,
    });
}

/** A person's links from the cache, if they were loaded. */
export function useCachedPersonShares() {
  const qc = useQueryClient();
  return (personId: number) =>
    qc.getQueryData<PersonShare[]>(qk.personShares.of(personId));
}
export type PersonShare = NonNullable<
  ReturnType<typeof usePersonShares>["data"]
>[number];

export const personShareUrl = (token: string) =>
  `${window.location.origin}/p/${token}`;

export type PersonShareInput = {
  message?: string | null;
  expiresOn?: string | null;
  /** A string sets it, null removes it, omitted keeps it. */
  password?: string | null;
  upiId?: string | null;
  payeeName?: string | null;
  payButton?: PersonShare["payButton"];
  participants?: PersonShare["participants"];
};

export function useSavePersonShare() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      personId,
      ...body
    }: PersonShareInput & { id?: number; personId: number }) =>
      callMsg(
        id
          ? api["person-shares"]({ id }).patch(body)
          : api["person-shares"].post({ personId, ...body }),
      ),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.personShares.all }),
    onError,
  });
}

export function useDeletePersonShare() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => callMsg(api["person-shares"]({ id }).delete()),
    onSuccess: ({ message }) => {
      toast.success(message);
      qc.invalidateQueries({ queryKey: qk.personShares.all });
    },
    onError,
  });
}

export const useSettlementClaims = (personId: number) =>
  useQuery({
    queryKey: qk.personShares.claims(personId),
    queryFn: () =>
      call(api["person-shares"].claims.get({ query: { personId } })),
  });

/** Confirming records a settlement, so balances everywhere refresh. */
export function useDecideSettlementClaim() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { confirm: number } | { dismiss: number }) =>
      callMsg(
        "dismiss" in v
          ? api["person-shares"].claims({ id: v.dismiss }).dismiss.post()
          : api["person-shares"].claims({ id: v.confirm }).confirm.post(),
      ),
    onSuccess: ({ message }) => {
      toast.success(message);
      invalidate(qc, [
        qk.personShares.all,
        qk.people.all,
        qk.splits.all,
        qk.splitGroups.all,
      ]);
    },
    onError,
  });
}

/* ---------- the public page (no login) ---------- */

export const usePublicPersonShare = (token: string) =>
  useQuery({
    queryKey: qk.personShares.public(token),
    queryFn: () => call(api.public["person-shares"]({ token }).get()),
    retry: false,
  });
export type PublicPersonShare = Extract<
  NonNullable<ReturnType<typeof usePublicPersonShare>["data"]>,
  { locked: false }
>;

export function useUnlockPersonShare(token: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (password: string) =>
      call(api.public["person-shares"]({ token }).unlock.post({ password })),
    onSuccess: () =>
      qc.invalidateQueries({ queryKey: qk.personShares.public(token) }),
  });
}

export function useReportSettlement(token: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: {
      amount: number;
      reference?: string | null;
      note?: string | null;
    }) => callMsg(api.public["person-shares"]({ token }).claims.post(body)),
    onSuccess: ({ message }) => {
      toast.success(message);
      qc.invalidateQueries({ queryKey: qk.personShares.public(token) });
    },
    onError,
  });
}
