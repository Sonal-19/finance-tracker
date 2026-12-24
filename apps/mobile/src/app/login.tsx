import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { KeyboardAvoidingView, Platform, ScrollView, Text } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { LoginActions, Or } from "@/components/login/login-actions";
import { LoginFields } from "@/components/login/login-fields";
import { LoginHeader } from "@/components/login/login-header";
import { styles } from "@/components/login/styles";
import { useLogin } from "@/components/login/use-login";
import { NativeButton } from "@/components/native/button";
import { Segmented } from "@/components/native/segmented";
import { SocialButton } from "@/components/social-buttons";
import { SITE_URL } from "@/lib/config";

export default function LoginScreen() {
  const state = useLogin();
  const {
    c,
    guest,
    mode,
    email,
    busy,
    error,
    linking,
    providers,
    scrollRef,
    onScroll,
    onScrollLayout,
    continueWith,
    switchMode,
  } = state;

  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: c.background }]}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? undefined : "padding"}
        style={styles.flex}
      >
        <ScrollView
          ref={scrollRef}
          onScroll={onScroll}
          scrollEventThrottle={32}
          onLayout={onScrollLayout}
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

          <LoginHeader {...state} />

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

          <LoginFields {...state} />

          {error ? (
            <Text style={[styles.error, { color: c.expense }]}>{error}</Text>
          ) : null}

          <LoginActions {...state} />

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
