import { sendsPhoto, SHARE_FIELD_LABEL, SHARE_FIELDS } from "$/lib/utils/share";
import { StyleSheet, Text, View } from "react-native";

import { Segmented } from "@/components/native/segmented";
import {
  FORMAT_OPTIONS,
  QR_STYLE_OPTIONS,
  TEMPLATE_OPTIONS,
} from "@/components/share/share-options";
import { useSharePrefs } from "@/lib/share-prefs";
import { useColors } from "@/lib/theme";

import { Row, Section } from "./row";

const FIELD_SUB = {
  AMOUNT: "The figure, on the picture and in the text",
  NOTE: "What you wrote on the entry",
  CATEGORY: "Its name and icon",
  DATE: "The day it happened",
  UPI: "Your UPI QR and ID, so they can scan and pay you",
} as const;

/**
 * Settings → Sharing: what Share sends without asking (`USER_CONFIG.SHARE`,
 * the same on every device). The share screen can still change any of it
 * for one share.
 */
export function SharingSection() {
  const c = useColors();
  const { prefs, set } = useSharePrefs();
  return (
    <>
      <Section title="SHARING" custom>
        <View style={styles.block}>
          <Text style={[styles.label, { color: c.foreground }]}>Send as</Text>
          <Segmented
            style={styles.segment}
            value={prefs.FORMAT}
            options={FORMAT_OPTIONS}
            onChange={(FORMAT) => set({ FORMAT })}
          />
          {sendsPhoto(prefs.FORMAT) ? (
            <>
              <Text style={[styles.label, { color: c.foreground }]}>
                Picture look
              </Text>
              <Segmented
                style={styles.segment}
                value={prefs.TEMPLATE}
                options={TEMPLATE_OPTIONS}
                onChange={(TEMPLATE) => set({ TEMPLATE })}
              />
              <Text style={[styles.label, { color: c.foreground }]}>
                QR code style
              </Text>
              <Segmented
                style={styles.segment}
                value={prefs.QR}
                options={QR_STYLE_OPTIONS}
                onChange={(QR) => set({ QR })}
              />
            </>
          ) : null}
        </View>
      </Section>
      <Section>
        {SHARE_FIELDS.map((f, i) => (
          <Row
            key={f}
            first={i === 0}
            symbol={prefs[f] === "shown" ? "eye" : "eye.slash"}
            title={`Show ${f === "UPI" ? "UPI QR" : SHARE_FIELD_LABEL[f].toLowerCase()}`}
            subtitle={FIELD_SUB[f]}
            toggle={{
              value: prefs[f] === "shown",
              onChange: (v) => set({ [f]: v ? "shown" : "hidden" }),
            }}
          />
        ))}
      </Section>
    </>
  );
}

const styles = StyleSheet.create({
  block: { padding: 16, gap: 8 },
  label: { fontSize: 15, fontWeight: "500" },
  segment: { width: "100%", height: 34, marginBottom: 4 },
});
