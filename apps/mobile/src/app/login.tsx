import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { type ComponentRef, useEffect, useRef, useState } from "react";
import {
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";

import { NativeButton } from "@/components/native/button";
import { Segmented } from "@/components/native/segmented";
import { PasswordInput } from "@/components/password-input";
import { SocialButton } from "@/components/social-buttons";
import {
  finishSignIn,
  passkeyLogin,
  passkeySupported,
  passwordLogin,
  register,
  sendSignUpCode,
  useAuthConfig,
} from "@/lib/auth";
import { SITE_URL } from "@/lib/config";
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

const OWL = require("@/assets/images/splash-icon.png");

type Mode = "signin" | "signup";
type Busy = "password" | "passkey" | SocialProvider;
/** An Apple / Google account whose email already has a SpentOwl account:
 * linked as soon as they sign in to that one. */
type Linking = { provider: SocialProvider; email: string; proof: SocialProof };

/**
 * Continue with Apple or Google (first), sign in (email or username +
 * password, or a passkey) and create an account, on one screen. Reached
 * from the welcome screen, or as a sheet from anywhere in account-free mode
 * when a feature needs an account.
 */
export default function LoginScreen() {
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
  // The last field's keyboard should leave the button under it in view, not
  // only the field (iOS scrolls just the focused field above the keyboard).
  // Only as far as the button: the form is centred, so scrolling to the end
  // also scrolled the empty space under it into view and the header off.
  const lastFocused = useRef(false);
  const offset = useRef(0);
  const viewHeight = useRef(0);
  const submitBottom = useRef(0);
  const insets = useSafeAreaInsets();
  // By the keyboard's height, not its position: inside the sheet the scroll
  // view measures from the sheet's top, the keyboard from the screen's.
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
      // Moving here from another field: the keyboard is already up.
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
          // Signed in all the same; they can link in Settings.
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

  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: c.background }]}>
      {/* iOS: the scroll view's own keyboard inset. The login is a page
          sheet for guests, and KeyboardAvoidingView measures against the
          screen, not the sheet, so it padded too little and hid the button. */}
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? undefined : "padding"}
        style={styles.flex}
      >
        <ScrollView
          ref={scrollRef}
          onScroll={(e) => {
            offset.current = e.nativeEvent.contentOffset.y;
          }}
          scrollEventThrottle={32}
          onLayout={(e) => {
            viewHeight.current = e.nativeEvent.layout.height;
          }}
          automaticallyAdjustKeyboardInsets
          contentContainerStyle={styles.body}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
        >
          {guest ? (
            <NativeButton
              label="Close"
              symbol="xmark"
              iconOnly
              variant="glass"
              color={c.foreground}
              onPress={() => router.back()}
              style={styles.close}
            />
          ) : null}

          <View style={styles.header}>
            <View style={[styles.mark, { backgroundColor: c.hero }]}>
              <Image source={OWL} style={styles.owl} contentFit="contain" />
            </View>
            <Text style={[styles.title, { color: c.foreground }]}>
              {linking
                ? "You already have an account"
                : mode === "signin"
                  ? "Welcome back"
                  : "Create your account"}
            </Text>
            <Text style={[styles.subtitle, { color: c.muted }]}>
              {linking
                ? `${linking.email} has a SpentOwl account. Sign in to it once and ${PROVIDER_NAMES[linking.provider]} is linked for next time.`
                : (p.reason ??
                  (mode === "signin"
                    ? "Sign in to sync your books across devices."
                    : "Free. Backs up your books and unlocks split & share, chat and receipt scanning."))}
            </Text>
          </View>

          {linking || !providers.length ? null : (
            <>
              {providers.map((provider) => (
                <SocialButton
                  key={provider}
                  provider={provider}
                  busy={busy === provider}
                  disabled={!!busy && busy !== provider}
                  onPress={() => void continueWith(provider)}
                />
              ))}
              <Or label="or use your email" />
            </>
          )}

          {linking ? null : (
            <Segmented
              value={mode}
              options={[
                { value: "signin", label: "Sign in" },
                { value: "signup", label: "Create account" },
              ]}
              onChange={switchMode}
              style={styles.segment}
            />
          )}

          {mode === "signin" ? (
            <>
              <TextInput
                {...field}
                placeholder="Email or username"
                autoCapitalize="none"
                autoComplete="username"
                textContentType="username"
                keyboardType="email-address"
                returnKeyType="next"
                value={login}
                onChangeText={setLogin}
                onSubmitEditing={() => passwordRef.current?.focus()}
              />
              <PasswordInput
                {...field}
                {...lastField}
                ref={passwordRef}
                placeholder="Password"
                autoComplete="current-password"
                textContentType="password"
                returnKeyType="go"
                value={password}
                onChangeText={setPassword}
                onSubmitEditing={submit}
              />
            </>
          ) : !signupsOpen ? (
            <Text style={[styles.note, { color: c.muted }]}>
              New sign-ups are closed right now. You can keep using SpentOwl
              without an account and move your entries over later.
            </Text>
          ) : codeSent ? (
            <>
              <Text style={[styles.note, { color: c.muted }]}>
                We emailed a 6-digit code to {email.trim()}.
              </Text>
              <TextInput
                {...field}
                placeholder="Code"
                keyboardType="number-pad"
                textContentType="oneTimeCode"
                autoComplete="one-time-code"
                {...lastField}
                maxLength={6}
                value={otp}
                onChangeText={setOtp}
                onSubmitEditing={submit}
              />
            </>
          ) : (
            <>
              <TextInput
                {...field}
                placeholder="Your name"
                autoCapitalize="words"
                autoComplete="name"
                textContentType="name"
                value={name}
                onChangeText={setName}
              />
              <TextInput
                {...field}
                placeholder="Username (friends tag you with it)"
                autoCapitalize="none"
                autoComplete="username-new"
                textContentType="username"
                maxLength={20}
                value={username}
                onChangeText={(v) =>
                  setUsername(v.toLowerCase().replace(/[^a-z0-9_]/g, ""))
                }
              />
              <TextInput
                {...field}
                placeholder="Email"
                autoCapitalize="none"
                autoComplete="email"
                textContentType="emailAddress"
                keyboardType="email-address"
                value={email}
                onChangeText={setEmail}
              />
              <PasswordInput
                {...field}
                {...lastField}
                placeholder="Password (8+ characters)"
                autoComplete="new-password"
                textContentType="newPassword"
                passwordRules="minlength: 8;"
                returnKeyType="go"
                value={password}
                onChangeText={setPassword}
                onSubmitEditing={submit}
              />
            </>
          )}

          {error ? (
            <Text style={[styles.error, { color: c.expense }]}>{error}</Text>
          ) : null}

          {mode === "signup" && !signupsOpen ? null : (
            <View
              onLayout={(e) => {
                const { y, height } = e.nativeEvent.layout;
                submitBottom.current = y + height;
              }}
            >
              <NativeButton
                wide
                label={
                  mode === "signin"
                    ? "Sign in"
                    : needsCode && !codeSent
                      ? "Email me a code"
                      : "Create account"
                }
                busy={busy === "password"}
                disabled={!!busy && busy !== "password"}
                onPress={submit}
              />
            </View>
          )}

          {mode === "signin" && passkeys ? (
            <>
              <Or label="or" />
              <NativeButton
                wide
                variant="glass"
                symbol="person.badge.key.fill"
                label="Sign in with a passkey"
                busy={busy === "passkey"}
                disabled={!!busy && busy !== "passkey"}
                onPress={() => run("passkey", passkeyLogin)}
              />
            </>
          ) : null}

          {mode === "signin" ? (
            <NativeButton
              variant="plain"
              label="Forgot password?"
              style={styles.link}
              onPress={() =>
                void WebBrowser.openBrowserAsync(`${SITE_URL}/forgot-password`)
              }
            />
          ) : null}

          {linking ? (
            <NativeButton
              variant="plain"
              label="Not now"
              color={c.muted}
              style={styles.link}
              onPress={() => {
                setLinking(null);
                setLogin("");
                setError(null);
              }}
            />
          ) : !guest ? (
            <NativeButton
              variant="plain"
              label="Use without an account"
              color={c.muted}
              style={styles.link}
              onPress={useWithout}
            />
          ) : null}

          {mode === "signup" || providers.length ? (
            <Text style={[styles.legal, { color: c.muted }]}>
              By creating an account you agree to the{" "}
              <Text
                style={{ color: c.primary }}
                onPress={() =>
                  void WebBrowser.openBrowserAsync(`${SITE_URL}/privacy`)
                }
              >
                privacy policy
              </Text>
              .
            </Text>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/** A line across with a word in it. */
function Or({ label }: { label: string }) {
  const c = useColors();
  const rule = [styles.rule, { backgroundColor: c.border }];
  return (
    <View style={styles.or}>
      <View style={rule} />
      <Text style={{ color: c.muted }}>{label}</Text>
      <View style={rule} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  body: { flexGrow: 1, justifyContent: "center", padding: 24, gap: 12 },
  close: { position: "absolute", top: 8, right: 16, zIndex: 1 },
  header: { alignItems: "center", gap: 8, marginBottom: 12 },
  mark: {
    width: 84,
    height: 84,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 8,
    borderCurve: "continuous",
  },
  owl: { width: 60, height: 64 },
  title: { fontSize: 28, fontWeight: "700", textAlign: "center" },
  subtitle: { fontSize: 15, textAlign: "center", lineHeight: 21 },
  segment: { height: 34, marginBottom: 4 },
  input: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 17,
  },
  note: { fontSize: 15, lineHeight: 21 },
  error: { fontSize: 15 },
  or: { flexDirection: "row", alignItems: "center", gap: 10 },
  rule: { flex: 1, height: StyleSheet.hairlineWidth },
  link: { alignSelf: "center" },
  legal: { fontSize: 12, textAlign: "center", lineHeight: 17 },
});
