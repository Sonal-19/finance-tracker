import * as WebBrowser from "expo-web-browser";
import { Text, View } from "react-native";

import { NativeButton } from "@/components/native/button";
import { passkeyLogin } from "@/lib/auth";
import { SITE_URL } from "@/lib/config";
import { useColors } from "@/lib/theme";

import { styles } from "./styles";
import type { LoginState } from "./use-login";

export function LoginActions({
  mode,
  signupsOpen,
  onSubmitLayout,
  needsCode,
  codeSent,
  busy,
  submit,
  passkeys,
  run,
  linking,
  c,
  setLinking,
  setLogin,
  setError,
  guest,
  useWithout,
}: Pick<
  LoginState,
  | "mode"
  | "signupsOpen"
  | "onSubmitLayout"
  | "needsCode"
  | "codeSent"
  | "busy"
  | "submit"
  | "passkeys"
  | "run"
  | "linking"
  | "c"
  | "setLinking"
  | "setLogin"
  | "setError"
  | "guest"
  | "useWithout"
>) {
  return (
    <>
      {mode === "signup" && !signupsOpen ? null : (
        <View onLayout={onSubmitLayout}>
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
    </>
  );
}

export function Or({ label }: { label: string }) {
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
