import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { type ComponentRef, useRef, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { PasswordInput } from "@/components/password-input";
import { SymbolView } from "@/components/symbol";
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
import { useColors } from "@/lib/theme";

const OWL = require("@/assets/images/splash-icon.png");

type Mode = "signin" | "signup";

/**
 * Sign in (email or username + password, or a passkey) and create an
 * account, on one screen. Reached from the welcome screen, or as a sheet
 * from anywhere in account-free mode when a feature needs an account.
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
  const [busy, setBusy] = useState<null | "password" | "passkey">(null);
  const [error, setError] = useState<string | null>(null);
  const passwordRef = useRef<ComponentRef<typeof TextInput>>(null);

  const signupsOpen = config?.registrationEnabled !== false;
  const needsCode = !!config?.registrationOtpRequired;
  const passkeys = config?.passkeyLoginEnabled !== false && passkeySupported();

  const run = async (
    kind: "password" | "passkey",
    fn: () => Promise<string | null>,
  ) => {
    setBusy(kind);
    setError(null);
    try {
      const token = await fn();
      if (!token) return;
      if (router.canDismiss()) router.dismissAll();
      await finishSignIn(token);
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
    return run("password", () =>
      register({
        name,
        username,
        email,
        password,
        otp: needsCode ? otp.trim() : undefined,
      }),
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
      <KeyboardAvoidingView behavior="padding" style={styles.flex}>
        <ScrollView
          contentContainerStyle={styles.body}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
        >
          {guest ? (
            <Pressable
              onPress={() => router.back()}
              hitSlop={12}
              style={styles.close}
              accessibilityLabel="Close"
            >
              <SymbolView
                name="xmark.circle.fill"
                size={30}
                tintColor={c.muted}
              />
            </Pressable>
          ) : null}

          <View style={styles.header}>
            <View style={[styles.mark, { backgroundColor: c.hero }]}>
              <Image source={OWL} style={styles.owl} contentFit="contain" />
            </View>
            <Text style={[styles.title, { color: c.foreground }]}>
              {mode === "signin" ? "Welcome back" : "Create your account"}
            </Text>
            <Text style={[styles.subtitle, { color: c.muted }]}>
              {p.reason ??
                (mode === "signin"
                  ? "Sign in to sync your books across devices."
                  : "Free. Backs up your books and unlocks split & share, chat and receipt scanning.")}
            </Text>
          </View>

          <View style={[styles.segment, { backgroundColor: c.card }]}>
            {(["signin", "signup"] as const).map((m) => (
              <Pressable
                key={m}
                onPress={() => switchMode(m)}
                style={[
                  styles.segmentItem,
                  mode === m && { backgroundColor: c.primary },
                ]}
                accessibilityRole="tab"
                accessibilityState={{ selected: mode === m }}
              >
                <Text
                  style={[
                    styles.segmentText,
                    { color: mode === m ? c.onPrimary : c.foreground },
                  ]}
                >
                  {m === "signin" ? "Sign in" : "Create account"}
                </Text>
              </Pressable>
            ))}
          </View>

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
            <Pressable
              onPress={submit}
              disabled={!!busy}
              style={({ pressed }) => [
                styles.button,
                {
                  backgroundColor: c.primary,
                  opacity: pressed || busy ? 0.8 : 1,
                },
              ]}
            >
              {busy === "password" ? (
                <ActivityIndicator color={c.onPrimary} />
              ) : (
                <Text style={[styles.buttonText, { color: c.onPrimary }]}>
                  {mode === "signin"
                    ? "Sign in"
                    : needsCode && !codeSent
                      ? "Email me a code"
                      : "Create account"}
                </Text>
              )}
            </Pressable>
          )}

          {mode === "signin" && passkeys ? (
            <>
              <View style={styles.or}>
                <View style={[styles.rule, { backgroundColor: c.border }]} />
                <Text style={{ color: c.muted }}>or</Text>
                <View style={[styles.rule, { backgroundColor: c.border }]} />
              </View>
              <Pressable
                onPress={() => run("passkey", passkeyLogin)}
                disabled={!!busy}
                style={({ pressed }) => [
                  styles.button,
                  styles.outline,
                  { borderColor: c.border, opacity: pressed ? 0.7 : 1 },
                ]}
              >
                {busy === "passkey" ? (
                  <ActivityIndicator color={c.primary} />
                ) : (
                  <>
                    <SymbolView
                      name="person.badge.key.fill"
                      size={20}
                      tintColor={c.primary}
                    />
                    <Text style={[styles.outlineText, { color: c.foreground }]}>
                      Sign in with a passkey
                    </Text>
                  </>
                )}
              </Pressable>
            </>
          ) : null}

          {mode === "signin" ? (
            <Pressable
              onPress={() =>
                void WebBrowser.openBrowserAsync(`${SITE_URL}/forgot-password`)
              }
              style={styles.link}
            >
              <Text style={[styles.linkText, { color: c.primary }]}>
                Forgot password?
              </Text>
            </Pressable>
          ) : null}

          {!guest ? (
            <Pressable onPress={useWithout} style={styles.link}>
              <Text style={[styles.linkText, { color: c.muted }]}>
                Use without an account
              </Text>
            </Pressable>
          ) : null}

          {mode === "signup" ? (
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
  segment: {
    flexDirection: "row",
    borderRadius: 12,
    padding: 3,
    marginBottom: 4,
  },
  segmentItem: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 10,
    alignItems: "center",
  },
  segmentText: { fontSize: 15, fontWeight: "600" },
  input: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 17,
  },
  note: { fontSize: 15, lineHeight: 21 },
  error: { fontSize: 15 },
  button: {
    marginTop: 4,
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 8,
    minHeight: 54,
  },
  buttonText: { color: "#fff", fontSize: 17, fontWeight: "600" },
  outline: { borderWidth: StyleSheet.hairlineWidth, marginTop: 0 },
  outlineText: { fontSize: 17, fontWeight: "600" },
  or: { flexDirection: "row", alignItems: "center", gap: 10 },
  rule: { flex: 1, height: StyleSheet.hairlineWidth },
  link: { alignItems: "center", paddingVertical: 6 },
  linkText: { fontSize: 15, fontWeight: "500" },
  legal: { fontSize: 12, textAlign: "center", lineHeight: 17 },
});
