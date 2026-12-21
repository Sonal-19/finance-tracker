import * as Application from "expo-application";
import * as WebBrowser from "expo-web-browser";
import { ScrollView, StyleSheet, Text } from "react-native";

import { AddFab } from "@/components/add-fab";
import { AppIconPicker } from "@/components/app-icon-picker";
import { pageMorph } from "@/components/morph";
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
    // The list stays the first view (a fragment, not a View) so the large
    // title collapses.
    <>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: c.background }}
        contentContainerStyle={styles.content}
      >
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
            zoomHref="/accounts"
            titleMorph={pageMorph("accounts")}
          />
          <Row
            symbol="tag.fill"
            title="Categories"
            zoomHref="/categories"
            titleMorph={pageMorph("categories")}
          />
          <Row
            symbol="book.closed.fill"
            title="Books"
            subtitle="Personal, Family, Office…"
            zoomHref="/books"
            titleMorph={pageMorph("books")}
          />
          <Row
            symbol="chart.pie.fill"
            title="Budgets"
            zoomHref="/budgets"
            titleMorph={pageMorph("budgets")}
          />
          {guest ? null : (
            <Row
              symbol="party.popper.fill"
              title="Events"
              subtitle="Trips, weddings, festivals: spending grouped together"
              zoomHref="/events"
              titleMorph={pageMorph("events")}
            />
          )}
          <Row
            symbol="arrow.triangle.2.circlepath"
            title="Recurring"
            subtitle="Rent, subscriptions, salary: added on their date"
            zoomHref="/recurring"
            titleMorph={pageMorph("recurring")}
          />
          <Row
            symbol="bell.badge.fill"
            title="Reminders"
            subtitle="Your own, and before recurring bills are due"
            zoomHref="/reminders"
            titleMorph={pageMorph("reminders")}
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
      <AddFab />
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: 16, gap: 10, paddingBottom: 140 },
  footnote: { fontSize: 12, textAlign: "center", marginTop: 8 },
});
