import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";

import type { SocialTicket } from "@/hooks/use-social";
import { api, call, callMsg } from "@/lib/api";
import { onError } from "@/lib/mutation-feedback";
import { qk } from "@/lib/query-keys";
import { useAuthStore } from "@/stores/auth-store";

export function useUpdateProfile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (b: {
      name?: string;
      username?: string;
      taggedExpenses?: "manual" | "auto";
      monthlyBudget?: number | null;
      upiId?: string | null;
    }) => callMsg(api.profile.patch(b)),
    onSuccess: ({ message, data }) => {
      toast.success(message);
      qc.setQueryData(qk.auth.me, data);
      qc.invalidateQueries({ queryKey: qk.budgets.all });
    },
    onError,
  });
}

/** People who may not tag you on splits. */
export const useBlockedUsers = () =>
  useQuery({
    queryKey: qk.profile.blocks,
    queryFn: () => call(api.profile.blocks.get()),
  });

export function useBlockUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (username: string) =>
      callMsg(api.profile.blocks.post({ username })),
    onSuccess: ({ message }) => {
      toast.success(message);
      qc.invalidateQueries({ queryKey: qk.profile.blocks });
    },
    onError,
  });
}

export function useUnblockUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (username: string) =>
      callMsg(api.profile.blocks({ username }).delete()),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.profile.blocks }),
    onError,
  });
}

/** Changes the password (other devices are logged out). */
export const useChangePassword = () =>
  useMutation({
    mutationFn: (body: { currentPassword: string; newPassword: string }) =>
      callMsg(api.profile["change-password"].post(body)),
    onSuccess: ({ message }) => toast.success(message),
    onError,
  });

/** Deletes the account (after the password, or Apple / Google again), then
 * signs out to the landing page. */
export function useDeleteAccount() {
  const qc = useQueryClient();
  const clearUser = useAuthStore((s) => s.clearUser);
  const navigate = useNavigate();
  return useMutation({
    mutationFn: (proof: { password: string } | { social: SocialTicket }) =>
      callMsg(api.profile.delete(proof)),
    onSuccess: ({ message }) => {
      toast.success(message);
      clearUser();
      qc.clear();
      navigate({ to: "/", replace: true });
    },
    onError,
  });
}
