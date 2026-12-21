import { queryOptions, useMutation } from "@tanstack/react-query";

import { api, call, callMsg } from "@/lib/api";
import { onError } from "@/lib/mutation-feedback";
import { qk } from "@/lib/query-keys";

/*
 * Signing in, signing up and resetting a password. Apart from use-auth.ts
 * (the session, loaded with the app shell) because only the lazy auth
 * screens use these. What happens next (navigate, next step) is the
 * screen's, passed as `onSuccess`.
 */

type LoginResult = Awaited<ReturnType<typeof login>>;
const login = (body: { email: string; password: string }) =>
  callMsg(api.auth.login.post(body));

export const useLogin = (onSuccess: (r: LoginResult) => void) =>
  useMutation({ mutationFn: login, onSuccess, onError });

export type RegisterBody = Parameters<typeof api.auth.register.post>[0];
const register = (body: RegisterBody) => callMsg(api.auth.register.post(body));

export const useRegister = (
  onSuccess: (r: Awaited<ReturnType<typeof register>>) => void,
) => useMutation({ mutationFn: register, onSuccess, onError });

/** Emails the sign-up code (when the server asks for one). */
export const useSendRegisterOtp = (
  onSuccess: (r: { message: string }) => void,
) =>
  useMutation({
    mutationFn: (body: { email: string; username: string }) =>
      callMsg(api.auth.register["send-otp"].post(body)),
    onSuccess,
    onError,
  });

export const useForgotPassword = (
  onSuccess: (r: { message: string }, email: string) => void,
) =>
  useMutation({
    mutationFn: (email: string) =>
      callMsg(api.auth.password.forgot.post({ email })),
    onSuccess,
    onError,
  });

export const useResetPassword = (onSuccess: (r: { message: string }) => void) =>
  useMutation({
    mutationFn: (body: { email: string; otp: string; password: string }) =>
      callMsg(api.auth.password.reset.post(body)),
    onSuccess,
    onError,
  });

/** Whether a username is free (cached briefly, so retyping is free). */
export const usernameAvailability = (name: string) =>
  queryOptions({
    queryKey: qk.usernameAvailable(name),
    queryFn: () =>
      call(api.auth["username-available"].get({ query: { username: name } })),
    staleTime: 10_000,
    retry: false,
  });
