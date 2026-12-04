import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { api } from "@/lib/api";
import { API_URL } from "@/lib/config";
import { useMe } from "@/lib/queries";
import { useSession } from "@/lib/session";
import { useColors } from "@/lib/theme";

export default function SettingsScreen() {
  const c = useColors();
  const me = useMe();
  const signOut = useSession((s) => s.signOut);

  const logout = () =>
    Alert.alert("Sign out?", undefined, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Sign out",
        style: "destructive",
        onPress: async () => {
          // Revoke on the server too; sign out locally even if it fails.
          await api.auth.logout.post().catch(() => {});
          await signOut();
        },
      },
    ]);

  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: c.background }]}>
      <View style={styles.content}>
        <Text style={[styles.title, { color: c.foreground }]}>Settings</Text>
        <View style={[styles.card, { backgroundColor: c.card }]}>
          <Text style={[styles.name, { color: c.foreground }]}>
            {me.data?.name ?? "…"}
          </Text>
          <Text style={{ color: c.muted }}>
            @{me.data?.username} · {me.data?.email}
          </Text>
        </View>
        <Pressable
          onPress={logout}
          style={[styles.card, { backgroundColor: c.card }]}
        >
          <Text style={[styles.danger, { color: c.expense }]}>Sign out</Text>
        </Pressable>
        <Text style={[styles.footnote, { color: c.muted }]}>{API_URL}</Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: 16, gap: 12 },
  title: { fontSize: 34, fontWeight: "700", marginBottom: 8 },
  card: { borderRadius: 16, padding: 16, gap: 4 },
  name: { fontSize: 18, fontWeight: "600" },
  danger: { fontSize: 17, fontWeight: "600" },
  footnote: { fontSize: 12, textAlign: "center", marginTop: 8 },
});
