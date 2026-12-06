import * as Application from "expo-application";
import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import type { ReactNode } from "react";
import {
  Alert,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { askForAccount } from "@/components/account-needed";
import { AppIconPicker } from "@/components/app-icon-picker";
import { NativeSwitch } from "@/components/native/switch";
import { type SFSymbol, SymbolView } from "@/components/symbol";
import { ThemePicker } from "@/components/theme-picker";
import { api, call } from "@/lib/api";
import { moveDeviceData } from "@/lib/auth";
import { API_URL, SITE_URL } from "@/lib/config";
import { haptic } from "@/lib/haptics";
import { UPI_ID } from "@/lib/links";
import { useLocal, wipeLocal } from "@/lib/local";
import { useDeleteMyAccount } from "@/lib/manage";
import { PHONE } from "@/lib/platform";
import { usePrefs } from "@/lib/prefs";
import { useMe } from "@/lib/queries";
import { useIsGuest, useSession } from "@/lib/session";
import { liveActivitiesAvailable } from "@/lib/shared";
import { useColors } from "@/lib/theme";
import { FtNative } from "../../../modules/ft-native";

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

const IOS = process.env.EXPO_OS === "ios";

/** Asks Android to add one of the app's Quick Settings tiles. */
async function addTile(which: "add" | "scan") {
  haptic("tap");
  const res = await FtNative?.addQuickTile?.(which).catch(() => "unsupported");
  if (res === "added") haptic("success");
  else if (res === "already")
    Alert.alert(
      "Already added",
      "Find it in Quick Settings: swipe down twice.",
    );
  else if (res === "unsupported")
    Alert.alert(
      "Add it from Quick Settings",
      "Swipe down twice, tap the pencil, and drag the SpentOwl tile in.",
    );
}

export default function SettingsScreen() {
  const c = useColors();
  const me = useMe();
  const signOut = useSession((s) => s.signOut);
  const prefs = usePrefs();
  const deleteMe = useDeleteMyAccount();
  const guest = useIsGuest();
  const leaveGuest = useSession((s) => s.leaveGuest);
  // Entries still on this iPhone after signing in ("Not now", or a failed move).
  const onDevice = useLocal((s) => s.txns.length);

  const eraseDevice = () => {
    haptic("warning");
    Alert.alert(
      `Erase everything on this ${PHONE}?`,
      "Every entry, budget and category you added without an account is deleted. This can't be undone.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Erase",
          style: "destructive",
          onPress: () => {
            wipeLocal();
            leaveGuest();
            haptic("success");
          },
        },
      ],
    );
  };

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

  // App Store 5.1.1(v): deleting the account must be possible in the app.
  const deleteAccount = () => {
    haptic("warning");
    Alert.alert(
      "Delete your account?",
      "Every transaction, split, book, attachment and setting is deleted for good. People you split with keep their own records. This can't be undone.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Continue",
          style: "destructive",
          onPress: () =>
            Alert.prompt(
              "Enter your password",
              "To confirm it's you.",
              [
                { text: "Cancel", style: "cancel" },
                {
                  text: "Delete account",
                  style: "destructive",
                  onPress: (password?: string) => {
                    if (!password) return;
                    deleteMe.mutate(password, {
                      onSuccess: async () => {
                        haptic("success");
                        await signOut();
                      },
                    });
                  },
                },
              ],
              "secure-text",
            ),
        },
      ],
    );
  };

  const editUpi = () => {
    haptic("tap");
    Alert.prompt(
      "Your UPI ID",
      "Shown to people you chat with as a QR code to scan and an ID to copy, and filled in on new share links. Leave empty to hide it.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Save",
          onPress: async (value?: string) => {
            const upiId = (value ?? "").trim();
            if (upiId && !UPI_ID.test(upiId)) {
              haptic("error");
              Alert.alert(
                "That doesn't look like a UPI ID",
                "It looks like name@bank.",
              );
              return;
            }
            try {
              await call(api.profile.patch({ upiId: upiId || null }));
              haptic("success");
              void me.refetch();
            } catch (e) {
              haptic("error");
              Alert.alert("Couldn't save", (e as Error).message);
            }
          },
        },
      ],
      "plain-text",
      me.data?.upiId ?? "",
      "email-address",
    );
  };

  const open = (path: string) =>
    void WebBrowser.openBrowserAsync(`${SITE_URL}${path}`);

  const card = [styles.card, { backgroundColor: c.card }];
  const label = [styles.section, { color: c.muted }];

  return (
    <SafeAreaView
      edges={["top"]}
      style={[styles.flex, { backgroundColor: c.background }]}
    >
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={[styles.title, { color: c.foreground }]}>Settings</Text>
        {guest ? (
          <View style={[card, styles.profile]}>
            <Text style={[styles.name, { color: c.foreground }]}>
              No account
            </Text>
            <Text style={{ color: c.muted, lineHeight: 20 }}>
              Everything is kept only on this {PHONE}. A free account backs it
              up, syncs it to your other devices and unlocks split & share, chat
              and receipt scanning.
            </Text>
            <View style={styles.accountButtons}>
              <Pressable
                onPress={() =>
                  askForAccount("Back up your books and sync every device.")
                }
                style={[styles.accountButton, { backgroundColor: c.primary }]}
              >
                <Text
                  style={[styles.accountButtonText, { color: c.onPrimary }]}
                >
                  Create account
                </Text>
              </Pressable>
              <Pressable
                onPress={() =>
                  askForAccount(
                    `Your entries on this ${PHONE} can move into it.`,
                    "signin",
                  )
                }
                style={[
                  styles.accountButton,
                  {
                    borderColor: c.border,
                    borderWidth: StyleSheet.hairlineWidth,
                  },
                ]}
              >
                <Text
                  style={[styles.accountButtonText, { color: c.foreground }]}
                >
                  Sign in
                </Text>
              </Pressable>
            </View>
          </View>
        ) : (
          <View style={[card, styles.profile]}>
            <Text style={[styles.name, { color: c.foreground }]}>
              {me.data?.name ?? "…"}
            </Text>
            <Text style={{ color: c.muted }}>
              @{me.data?.username} · {me.data?.email}
            </Text>
          </View>
        )}
        {!guest && onDevice ? (
          <View style={card}>
            <Row
              first
              symbol="square.and.arrow.up.on.square.fill"
              title={`Move ${onDevice} ${onDevice === 1 ? "entry" : "entries"} from this ${PHONE}`}
              subtitle="Added before you signed in; they're only on this phone"
              onPress={() => void moveDeviceData()}
            />
          </View>
        ) : null}

        {guest ? null : (
          <>
            <Text style={label}>GET PAID</Text>
            <View style={card}>
              <Row
                first
                symbol="qrcode"
                title="UPI ID"
                subtitle={
                  me.data?.upiId ??
                  "Add yours so people can pay you back by scanning a QR"
                }
                onPress={editUpi}
              />
            </View>
          </>
        )}

        <Text style={label}>MANAGE</Text>
        <View style={card}>
          <Row
            first
            symbol="creditcard.fill"
            title="Payment methods"
            subtitle="Bank, cash, cards and wallets, with balances"
            onPress={() => router.push("/accounts")}
          />
          <Row
            symbol="tag.fill"
            title="Categories"
            onPress={() => router.push("/categories")}
          />
          <Row
            symbol="book.closed.fill"
            title="Books"
            subtitle="Personal, Family, Office…"
            onPress={() => router.push("/books")}
          />
          <Row
            symbol="chart.pie.fill"
            title="Budgets"
            onPress={() => router.push("/budgets")}
          />
          {guest ? null : (
            <Row
              symbol="party.popper.fill"
              title="Events"
              subtitle="Trips, weddings, festivals: spending grouped together"
              onPress={() => router.push("/events")}
            />
          )}
          <Row
            symbol="arrow.triangle.2.circlepath"
            title="Recurring"
            subtitle="Rent, subscriptions, salary: added on their date"
            onPress={() => router.push("/recurring")}
          />
          <Row
            symbol="bell.badge.fill"
            title="Reminders"
            subtitle="Your own, and before recurring bills are due"
            onPress={() => router.push("/reminders")}
          />
        </View>

        <Text style={label}>APPEARANCE</Text>
        <View style={card}>
          <ThemePicker />
        </View>

        {IOS ? (
          <>
            <Text style={label}>APP ICON</Text>
            <View style={card}>
              <AppIconPicker />
            </View>
          </>
        ) : null}

        <Text style={label}>TOUCH & GESTURES</Text>
        <View style={card}>
          <Row
            first
            symbol="iphone.radiowaves.left.and.right"
            title="Haptics"
            subtitle="A tick on taps, swipes and saves"
            right={
              <NativeSwitch
                value={prefs.haptics}
                onChange={toggle("haptics")}
              />
            }
          />
          <Row
            symbol="hand.draw"
            title="Swipe actions"
            subtitle="Swipe rows for Edit, Copy and Delete"
            right={
              <NativeSwitch value={prefs.swipe} onChange={toggle("swipe")} />
            }
          />
        </View>

        {/* Live Activities, widgets, Control Center and Siri are iPhone-only. */}
        {IOS ? (
          <>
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
                  <NativeSwitch
                    value={prefs.liveActivity}
                    onChange={toggle("liveActivity")}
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
          </>
        ) : null}

        {/* Android's stand-in for Control Center: Quick Settings tiles. */}
        {FtNative?.addQuickTile ? (
          <>
            <Text style={label}>QUICK SETTINGS</Text>
            <View style={card}>
              <Row
                first
                symbol="plus.circle.fill"
                title="Add expense tile"
                subtitle="Swipe down twice and tap to add an expense"
                onPress={() => void addTile("add")}
              />
              <Row
                symbol="doc.text.viewfinder"
                title="Scan receipt tile"
                subtitle="Opens the receipt camera from anywhere"
                onPress={() => void addTile("scan")}
              />
            </View>
          </>
        ) : null}

        <Text style={label}>ABOUT</Text>
        <View style={card}>
          <Row
            first
            symbol="hand.raised.fill"
            title="Privacy policy"
            onPress={() => open("/privacy")}
          />
          <Row
            symbol="questionmark.circle.fill"
            title="Help & support"
            onPress={() => open("/support")}
          />
        </View>

        {guest ? (
          <View style={card}>
            <Row
              first
              symbol="trash.fill"
              title={`Erase data on this ${PHONE}`}
              onPress={eraseDevice}
            />
          </View>
        ) : (
          <View style={card}>
            <Row
              first
              symbol="rectangle.portrait.and.arrow.right"
              title="Sign out"
              onPress={logout}
            />
            <Row
              symbol="trash.fill"
              title={deleteMe.isPending ? "Deleting…" : "Delete account"}
              onPress={deleteMe.isPending ? undefined : deleteAccount}
            />
          </View>
        )}
        <Text style={[styles.footnote, { color: c.muted }]}>
          SpentOwl {Application.nativeApplicationVersion} (
          {Application.nativeBuildVersion}){__DEV__ ? ` · ${API_URL}` : ""}
        </Text>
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
  accountButtons: { flexDirection: "row", gap: 10, marginTop: 10 },
  accountButton: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center",
  },
  accountButtonText: { color: "#fff", fontSize: 16, fontWeight: "600" },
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
