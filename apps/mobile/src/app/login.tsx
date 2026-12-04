import * as Haptics from "expo-haptics";
import { useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ApiError, api, call } from "@/lib/api";
import { useSession } from "@/lib/session";
import { useColors } from "@/lib/theme";

export default function LoginScreen() {
  const c = useColors();
  const signIn = useSession((s) => s.signIn);
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (!login.trim() || !password) return;
    setBusy(true);
    setError(null);
    try {
      const user = await call(
        api.auth.login.post({ email: login.trim(), password }),
      );
      if (!user?.token) throw new ApiError("The server sent no session", 0);
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      await signIn(user.token);
    } catch (e) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setError(e instanceof Error ? e.message : "Couldn't sign in");
    } finally {
      setBusy(false);
    }
  };

  const input = [
    styles.input,
    { backgroundColor: c.card, borderColor: c.border, color: c.foreground },
  ];

  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: c.background }]}>
      <KeyboardAvoidingView behavior="padding" style={styles.body}>
        <View style={styles.header}>
          <Text style={[styles.title, { color: c.foreground }]}>
            Finance Tracker
          </Text>
          <Text style={[styles.subtitle, { color: c.muted }]}>
            Sign in to your books
          </Text>
        </View>

        <TextInput
          style={input}
          placeholder="Email or username"
          placeholderTextColor={c.muted}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="username"
          textContentType="username"
          keyboardType="email-address"
          returnKeyType="next"
          value={login}
          onChangeText={setLogin}
        />
        <TextInput
          style={input}
          placeholder="Password"
          placeholderTextColor={c.muted}
          secureTextEntry
          autoComplete="current-password"
          textContentType="password"
          returnKeyType="go"
          value={password}
          onChangeText={setPassword}
          onSubmitEditing={submit}
        />

        {error ? (
          <Text style={[styles.error, { color: c.expense }]}>{error}</Text>
        ) : null}

        <Pressable
          onPress={submit}
          disabled={busy}
          style={({ pressed }) => [
            styles.button,
            { backgroundColor: c.primary, opacity: pressed || busy ? 0.8 : 1 },
          ]}
        >
          {busy ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.buttonText}>Sign in</Text>
          )}
        </Pressable>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  body: { flex: 1, justifyContent: "center", padding: 24, gap: 12 },
  header: { marginBottom: 24, gap: 6 },
  title: { fontSize: 34, fontWeight: "700" },
  subtitle: { fontSize: 17 },
  input: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 17,
  },
  error: { fontSize: 15 },
  button: {
    marginTop: 8,
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: "center",
  },
  buttonText: { color: "#fff", fontSize: 17, fontWeight: "600" },
});
