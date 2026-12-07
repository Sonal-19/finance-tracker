import * as Application from "expo-application";
import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { ScrollView, StyleSheet, Text } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { AppIconPicker } from "@/components/app-icon-picker";
import { useAccountActions } from "@/components/settings/account-actions";
import {
  GesturesSection,
  IphoneExtrasSections,
  QuickSettingsSection,
} from "@/components/settings/device-sections";
import { ProfileCard } from "@/components/settings/profile-card";
import { Row, Section } from "@/components/settings/row";
import { SharingSection } from "@/components/settings/sharing-section";
import { ThemePicker } from "@/components/theme-picker";
import { moveDeviceData } from "@/lib/auth";
import { API_URL, SITE_URL } from "@/lib/config";
import { useLocal } from "@/lib/local";
import { IOS, PHONE } from "@/lib/platform";
import { useMe } from "@/lib/queries";
import { useIsGuest } from "@/lib/session";
import { useColors } from "@/lib/theme";

/**
 * Settings tab. Each group is its own component in `components/settings/`;
 * this file only orders them.
 */
export default function SettingsScreen() {
  const c = useColors();
  const me = useMe();
  const guest = useIsGuest();
  const actions = useAccountActions();
  // Entries still on this phone after signing in ("Not now", or a failed move).
  const onDevice = useLocal((s) => s.txns.length);
  const open = (path: string) =>
    void WebBrowser.openBrowserAsync(`${SITE_URL}${path}`);

  return (
    <SafeAreaView
      edges={["top"]}
      style={[styles.flex, { backgroundColor: c.background }]}
    >
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={[styles.title, { color: c.foreground }]}>Settings</Text>
        <ProfileCard />
        {!guest && onDevice ? (
          <Section>
            <Row
              first
              symbol="square.and.arrow.up.on.square.fill"
              title={`Move ${onDevice} ${onDevice === 1 ? "entry" : "entries"} from this ${PHONE}`}
              subtitle="Added before you signed in; they're only on this phone"
              onPress={() => void moveDeviceData()}
            />
          </Section>
        ) : null}

        {guest ? null : (
          <Section title="GET PAID">
            <Row
              first
              symbol="qrcode"
              title="UPI ID"
              subtitle={
                me.data?.upiId ??
                "Add yours so people can pay you back by scanning a QR"
              }
              onPress={actions.editUpi}
            />
          </Section>
        )}

        <Section title="MANAGE">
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
        </Section>

        <Section title="APPEARANCE">
          <ThemePicker />
        </Section>
        {IOS ? (
          <Section title="APP ICON">
            <AppIconPicker />
          </Section>
        ) : null}

        <SharingSection />
        <GesturesSection />
        <IphoneExtrasSections />
        <QuickSettingsSection />

        <Section title="ABOUT">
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
        </Section>

        {guest ? (
          <Section>
            <Row
              first
              symbol="trash.fill"
              title={`Erase data on this ${PHONE}`}
              onPress={actions.eraseDevice}
            />
          </Section>
        ) : (
          <Section>
            <Row
              first
              symbol="rectangle.portrait.and.arrow.right"
              title="Sign out"
              onPress={actions.logout}
            />
            <Row
              symbol="trash.fill"
              title={actions.deleting ? "Deleting…" : "Delete account"}
              onPress={actions.deleting ? undefined : actions.deleteAccount}
            />
          </Section>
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
  footnote: { fontSize: 12, textAlign: "center", marginTop: 8 },
});
