import { router, useLocalSearchParams } from "expo-router";
import { type ComponentRef, useEffect, useRef, useState } from "react";
import {
  Alert,
  Keyboard,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  ScrollView,
  TextInput,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  finishSignIn,
  passkeySupported,
  passwordLogin,
  register,
  sendSignUpCode,
  useAuthConfig,
} from "@/lib/auth";
import { haptic } from "@/lib/haptics";
import { seedLocal } from "@/lib/local";
import { useIsGuest, useSession } from "@/lib/session";
import {
  linkWith,
  PROVIDER_NAMES,
  type SocialProof,
  type SocialProvider,
  socialSignIn,
  useSocialProviders,
} from "@/lib/social";
import { useColors } from "@/lib/theme";

import { styles } from "./styles";

type Mode = "signin" | "signup";

type Busy = "password" | "passkey" | SocialProvider;

type Linking = { provider: SocialProvider; email: string; proof: SocialProof };

export function useLogin() {
  const c = useColors();
  const p = useLocalSearchParams<{ mode?: Mode; reason?: string }>();
  const guest = useIsGuest();
  const startGuest = useSession((s) => s.startGuest);
  const config = useAuthConfig().data;
  const [mode, setMode] = useState<Mode>(
    p.mode === "signup" ? "signup" : "signin",
  );
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [codeSent, setCodeSent] = useState(false);
  const [busy, setBusy] = useState<null | Busy>(null);
  const [error, setError] = useState<string | null>(null);
  const [linking, setLinking] = useState<Linking | null>(null);
  const providers = useSocialProviders();
  const passwordRef = useRef<ComponentRef<typeof TextInput>>(null);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const lastFocused = useRef(false);
  const offset = useRef(0);
  const viewHeight = useRef(0);
  const submitBottom = useRef(0);
  const insets = useSafeAreaInsets();
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    offset.current = e.nativeEvent.contentOffset.y;
  };
  const onScrollLayout = (e: LayoutChangeEvent) => {
    viewHeight.current = e.nativeEvent.layout.height;
  };
  const onSubmitLayout = (e: LayoutChangeEvent) => {
    const { y, height } = e.nativeEvent.layout;
    submitBottom.current = y + height;
  };
  const reveal = (keyboardHeight: number) => {
    const visible = viewHeight.current - (keyboardHeight - insets.bottom);
    const y = submitBottom.current + 16 - visible;
    if (y > offset.current) scrollRef.current?.scrollTo({ y });
  };
  useEffect(() => {
    const sub = Keyboard.addListener("keyboardDidShow", (e) => {
      if (lastFocused.current) reveal(e.endCoordinates.height);
    });
    return () => sub.remove();
  });
  const lastField = {
    onFocus: () => {
      lastFocused.current = true;
      const kb = Keyboard.metrics();
      if (Keyboard.isVisible() && kb) setTimeout(() => reveal(kb.height), 100);
    },
    onBlur: () => {
      lastFocused.current = false;
    },
  };

  const signupsOpen = config?.registrationEnabled !== false;
  const needsCode = !!config?.registrationOtpRequired;
  const passkeys = config?.passkeyLoginEnabled !== false && passkeySupported();

  const run = async (
    kind: Busy,
    fn: () => Promise<string | null>,
    isNew = false,
  ) => {
    setBusy(kind);
    setError(null);
    try {
      const token = await fn();
      if (!token) return;
      if (linking)
        await linkWith(token, linking.proof).catch((e: Error) =>
          Alert.alert(
            `${PROVIDER_NAMES[linking.provider]} isn't linked`,
            e.message,
          ),
        );
      if (router.canDismiss()) router.dismissAll();
      await finishSignIn(token, isNew);
    } catch (e) {
      haptic("error");
      setError(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setBusy(null);
    }
  };

  const continueWith = async (provider: SocialProvider) => {
    setBusy(provider);
    setError(null);
    try {
      const res = await socialSignIn(provider);
      if (!res) return;
      if (res.status === "needs_link") {
        haptic("warning");
        setLinking(res);
        setMode("signin");
        setLogin(res.email);
        return;
      }
      if (router.canDismiss()) router.dismissAll();
      await finishSignIn(res.token, res.isNew);
    } catch (e) {
      haptic("error");
      setError(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setBusy(null);
    }
  };

  const submit = () => {
    if (mode === "signin") {
      if (!login.trim() || !password) return haptic("warning");
      return run("password", () => passwordLogin(login, password));
    }
    if (
      !name.trim() ||
      !username.trim() ||
      !email.trim() ||
      password.length < 8
    )
      return setError(
        password && password.length < 8
          ? "Use at least 8 characters for the password."
          : "Fill in every field.",
      );
    if (needsCode && !codeSent)
      return run("password", async () => {
        await sendSignUpCode(email.trim(), username.trim());
        setCodeSent(true);
        haptic("success");
        return null;
      });
    return run(
      "password",
      () =>
        register({
          name,
          username,
          email,
          password,
          otp: needsCode ? otp.trim() : undefined,
        }),
      true,
    );
  };

  const switchMode = (m: Mode) => {
    haptic("select");
    setMode(m);
    setError(null);
  };

  const useWithout = () => {
    haptic("light");
    seedLocal();
    startGuest();
    router.replace("/");
  };

  const input = [
    styles.input,
    { backgroundColor: c.card, borderColor: c.border, color: c.foreground },
  ];
  const field = {
    placeholderTextColor: c.muted,
    style: input,
    autoCorrect: false,
  } as const;
  return {
    c,
    p,
    guest,
    mode,
    login,
    setLogin,
    password,
    setPassword,
    name,
    setName,
    username,
    setUsername,
    email,
    setEmail,
    otp,
    setOtp,
    codeSent,
    busy,
    error,
    setError,
    linking,
    setLinking,
    providers,
    passwordRef,
    scrollRef,
    onScroll,
    onScrollLayout,
    onSubmitLayout,
    lastField,
    signupsOpen,
    needsCode,
    passkeys,
    run,
    continueWith,
    submit,
    switchMode,
    useWithout,
    field,
  };
}

export type LoginState = ReturnType<typeof useLogin>;
