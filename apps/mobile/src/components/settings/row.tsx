import type { Href } from "expo-router";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { MaybeMorph } from "@/components/morph";
import { RowDivider, useTextInset } from "@/components/row-divider";
import { type SFSymbol, SymbolView } from "@/components/symbol";
import { ZoomLink } from "@/components/zoom-link";
import { pressedStyle, useRipple, useTapGuard } from "@/lib/press";
import { useColors } from "@/lib/theme";

/** One settings row: icon, title, optional subtitle and a control. */
export function Row(props: {
  symbol?: SFSymbol;
  /** Drawn instead of `symbol` (a brand mark). */
  icon?: ReactNode;
  title: string;
  subtitle?: string;
  right?: ReactNode;
  onPress?: () => void;
  /** Opens this screen with the iOS zoom from the row; `onPress` still runs first. */
  zoomHref?: Href;
  /** Flies into the opened screen's `PageTitle` with this id. */
  titleMorph?: string;
  first?: boolean;
}) {
  const tap = useTapGuard();
  const c = useColors();
  const inset = useTextInset();
  const ripple = useRipple();
  return (
    <ZoomLink href={props.zoomHref} onPress={props.onPress}>
      <Pressable
        onPressIn={tap.onPressIn}
        android_ripple={ripple}
        onPress={(e) => {
          if (tap.moved(e)) e.preventDefault();
          else if (!props.zoomHref) props.onPress?.();
        }}
        disabled={!props.onPress && !props.zoomHref}
        // A row that only holds a control must not hide it from VoiceOver.
        accessible={!!props.onPress || !!props.zoomHref || !props.right}
      >
        {({ pressed }) => (
          <View style={[styles.row, pressedStyle(pressed)]}>
            {props.first ? null : <RowDivider left={inset.left} />}
            {props.icon ??
              (props.symbol ? (
                <SymbolView
                  name={props.symbol}
                  size={22}
                  tintColor={c.primary}
                />
              ) : null)}
            <View style={styles.rowText} onLayout={inset.onLayout}>
              <MaybeMorph id={props.titleMorph}>
                <Text style={[styles.rowTitle, { color: c.foreground }]}>
                  {props.title}
                </Text>
              </MaybeMorph>
              {props.subtitle ? (
                <Text style={[styles.rowSub, { color: c.muted }]}>
                  {props.subtitle}
                </Text>
              ) : null}
            </View>
            {props.right}
          </View>
        )}
      </Pressable>
    </ZoomLink>
  );
}

/** A titled group of rows (title optional). */
export function Section(props: { title?: string; children: ReactNode }) {
  const c = useColors();
  return (
    <>
      {props.title ? (
        <Text style={[styles.section, { color: c.muted }]}>{props.title}</Text>
      ) : null}
      <SettingsCard>{props.children}</SettingsCard>
    </>
  );
}

export function SettingsCard(props: { children: ReactNode; padded?: boolean }) {
  const c = useColors();
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: c.card },
        props.padded && styles.padded,
      ]}
    >
      {props.children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 16, overflow: "hidden" },
  padded: { padding: 16, gap: 4 },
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
});
