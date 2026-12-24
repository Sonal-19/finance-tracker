import { useQuery } from "@tanstack/react-query";
import { Alert, Platform } from "react-native";
import { Passkey } from "react-native-passkey";

import { PHONE } from "@/lib/platform";

import { api, ApiError, call } from "./api";
import { carryGuestAvatar } from "./avatar";
import { forgetCache, queryClient } from "./cache";
import { haptic } from "./haptics";
import { useSession } from "./session";
import { hasLocalData, localEntryCount, moveLocalIntoAccount } from "./upgrade";

const RP_ID = "spentowl.com";

export const useAuthConfig = () =>
  useQuery({
    queryKey: ["auth", "config"],
    queryFn: () => call(api.auth.config.get()),
    staleTime: 10 * 60_000,
  });

const tokenOf = (user: { token?: string } | null) => {
  if (!user?.token) throw new ApiError("The server sent no session", 0);
  return user.token;
};

export const passwordLogin = async (login: string, password: string) =>
  tokenOf(await call(api.auth.login.post({ email: login.trim(), password })));

export type SignUp = {
  name: string;
  username: string;
  email: string;
  password: string;
  otp?: string;
};

export const sendSignUpCode = (email: string, username: string) =>
  call(api.auth.register["send-otp"].post({ email, username }));

export const register = async (body: SignUp) =>
  tokenOf(
    await call(
      api.auth.register.post({
        ...body,
        name: body.name.trim(),
        email: body.email.trim(),
        username: body.username.trim(),
      }),
    ),
  );

export const passkeySupported = () => {
  try {
    return Passkey.isSupported();
  } catch {
    return false;
  }
};

export async function passkeyLogin() {
  const options = await call(api.auth.passkey.login.options.post());
  if (!options) throw new ApiError("Passkey sign-in isn't available", 0);
  let credential: Awaited<ReturnType<typeof Passkey.get>>;
  try {
    credential = await Passkey.get({
      challenge: options.challenge,
      rpId: RP_ID,
      userVerification: "required",
    });
  } catch (e) {
    const err = e as { error?: string; message?: string };
    if (
      err?.error === "UserCancelled" ||
      (err?.error === "RequestFailed" && Platform.OS === "ios")
    )
      return null;
    if (err?.error === "NoCredentials")
      throw new ApiError(
        "No SpentOwl passkey on this phone. Add one at spentowl.com (Settings → Passkeys) with Google Password Manager, or sign in with your email.",
        0,
      );
    throw new ApiError(err?.message ?? "Couldn't use a passkey", 0);
  }
  return tokenOf(
    await call(
      api.auth.passkey.login.verify.post({
        challengeId: options.challengeId,
        credential,
      }),
    ),
  );
}

export async function finishSignIn(token: string, isNew = false) {
  const fromDevice = hasLocalData();
  await useSession.getState().signIn(token);
  await forgetCache();
  haptic("success");
  void carryGuestAvatar(isNew).then(() => queryClient.invalidateQueries());
  if (!fromDevice) return;
  const n = localEntryCount();
  Alert.alert(
    "Bring your entries along?",
    n
      ? `${n} ${n === 1 ? "entry" : "entries"} you added on this ${PHONE} can move into your account, so they're backed up and on every device.`
      : `Your budgets and categories from this ${PHONE} can move into your account.`,
    [
      {
        text: "Not now",
        style: "cancel",
        onPress: () =>
          Alert.alert(
            `Kept on this ${PHONE}`,
            "They stay here. Sign out and choose “Use without an account” to see them again.",
          ),
      },
      { text: "Move them", onPress: () => void moveDeviceData() },
    ],
  );
}

export async function moveDeviceData() {
  try {
    const moved = await moveLocalIntoAccount();
    await queryClient.invalidateQueries();
    haptic("success");
    if (moved)
      Alert.alert(
        "All moved",
        `${moved} ${moved === 1 ? "entry is" : "entries are"} now in your account.`,
      );
  } catch (e) {
    haptic("error");
    Alert.alert(
      "Couldn't move everything",
      `${e instanceof Error ? e.message : "Something went wrong"}. Nothing was lost: try again.`,
      [
        { text: "Later", style: "cancel" },
        { text: "Try again", onPress: () => void moveDeviceData() },
      ],
    );
  }
}
