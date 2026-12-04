import { type SFSymbol, SymbolView } from "expo-symbols";
import type { ReactNode } from "react";
import {
  Alert,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { AppIconPicker } from "@/components/app-icon-picker";
import { api } from "@/lib/api";
import { API_URL } from "@/lib/config";
import { haptic } from "@/lib/haptics";
import { usePrefs } from "@/lib/prefs";
import { useMe } from "@/lib/queries";
import { useSession } from "@/lib/session";
import { liveActivitiesAvailable } from "@/lib/shared";
import { useColors } from "@/lib/theme";

function Row(props: {
  symbol: SFSymbol;
  title: string;
  subtitle?: string;
  right?: ReactNode;
  onPress?: () => void;
  first?: boolean;
}) {
  const c = useColors();
  return (
    <Pressable
      onPress={props.onPress}
      disabled={!props.onPress}
      style={({ pressed }) => [
        styles.row,
        !props.first && {
          borderTopWidth: StyleSheet.hairlineWidth,
          borderTopColor: c.border,
        },
        pressed && { opacity: 0.6 },
      ]}
    >
      <SymbolView name={props.symbol} size={22} tintColor={c.primary} />
      <View style={styles.rowText}>
        <Text style={[styles.rowTitle, { color: c.foreground }]}>
          {props.title}
        </Text>
        {props.subtitle ? (
          <Text style={[styles.rowSub, { color: c.muted }]}>
            {props.subtitle}
          </Text>
        ) : null}
      </View>
      {props.right}
    </Pressable>
  );
}

export default function SettingsScreen() {
  const c = useColors();
  const me = useMe();
  const signOut = useSession((s) => s.signOut);
  const prefs = usePrefs();

  const toggle =
    (key: "haptics" | "swipe" | "liveActivity") => (v: boolean) => {
      prefs.set({ [key]: v });
      // Turning haptics on should be felt; off stays silent.
      haptic(v ? "success" : "light");
    };

  const logout = () => {
    haptic("warning");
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
  };

  const card = [styles.card, { backgroundColor: c.card }];
  const label = [styles.section, { color: c.muted }];

  return (
    <SafeAreaView
      edges={["top"]}
      style={[styles.flex, { backgroundColor: c.background }]}
    >
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={[styles.title, { color: c.foreground }]}>Settings</Text>
        <View style={[card, styles.profile]}>
          <Text style={[styles.name, { color: c.foreground }]}>
            {me.data?.name ?? "…"}
          </Text>
          <Text style={{ color: c.muted }}>
            @{me.data?.username} · {me.data?.email}
          </Text>
        </View>

        <Text style={label}>APP ICON</Text>
        <View style={card}>
          <AppIconPicker />
        </View>

        <Text style={label}>TOUCH & GESTURES</Text>
        <View style={card}>
          <Row
            first
            symbol="iphone.radiowaves.left.and.right"
            title="Haptics"
            subtitle="A tick on taps, swipes and saves"
            right={
              <Switch value={prefs.haptics} onValueChange={toggle("haptics")} />
            }
          />
          <Row
            symbol="hand.draw"
            title="Swipe actions"
            subtitle="Swipe rows for Edit, Copy and Delete"
            right={
              <Switch value={prefs.swipe} onValueChange={toggle("swipe")} />
            }
          />
        </View>

        <Text style={label}>LOCK SCREEN & WIDGETS</Text>
        <View style={card}>
          <Row
            first
            symbol="bolt.badge.clock"
            title="Live Activity"
            subtitle={
              liveActivitiesAvailable()
                ? "Today's spending on the Lock Screen and Dynamic Island"
                : "Turn on Live Activities for SpentOwl in iOS Settings"
            }
            right={
              <Switch
                value={prefs.liveActivity}
                onValueChange={toggle("liveActivity")}
                disabled={!liveActivitiesAvailable()}
              />
            }
          />
          <Row
            symbol="square.grid.2x2"
            title="Widgets"
            subtitle="Spending, Quick Add and Recent: press and hold the Home Screen, tap Edit → Add Widget"
          />
          <Row
            symbol="switch.2"
            title="Control Center"
            subtitle="Add Expense / Add Income buttons: open Control Center and tap +"
          />
        </View>

        <Text style={label}>SIRI & SHORTCUTS</Text>
        <View style={card}>
          <Row
            first
            symbol="mic.fill"
            title={'"Log an expense in SpentOwl"'}
            subtitle="Logs it without opening the app"
          />
          <Row
            symbol="chart.bar.fill"
            title={'"How much did I spend in SpentOwl"'}
            subtitle="This month, today and what's left of the budget"
          />
          <Row
            symbol="square.stack.3d.up.fill"
            title="Open Shortcuts"
            subtitle="Use these in automations or on the Action button"
            onPress={() => void Linking.openURL("shortcuts://")}
          />
        </View>

        <View style={card}>
          <Row
            first
            symbol="rectangle.portrait.and.arrow.right"
            title="Sign out"
            onPress={logout}
          />
        </View>
        <Text style={[styles.footnote, { color: c.muted }]}>{API_URL}</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: 16, gap: 10, paddingBottom: 120 },
  title: { fontSize: 34, fontWeight: "700", marginBottom: 8 },
  card: { borderRadius: 16, overflow: "hidden" },
  profile: { padding: 16, gap: 4 },
  name: { fontSize: 18, fontWeight: "600" },
  section: { fontSize: 13, fontWeight: "600", marginTop: 12, marginLeft: 4 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  rowText: { flex: 1, gap: 2 },
  rowTitle: { fontSize: 16 },
  rowSub: { fontSize: 13 },
  footnote: { fontSize: 12, textAlign: "center", marginTop: 8 },
});
