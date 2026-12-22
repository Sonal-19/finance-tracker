import { type Href, router } from "expo-router";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { FaceView } from "@/components/avatar";
import { EntityIcon } from "@/components/entity-icon";
import { Link } from "@/components/menu-link";
import { MaybeMorph, Morph } from "@/components/morph";
import { NativeSwitch } from "@/components/native/switch";
import { RowDivider, useTextInset } from "@/components/row-divider";
import { type SFSymbol, SymbolView } from "@/components/symbol";
import { ZoomLink } from "@/components/zoom-link";
import { type Face, faceLook } from "@/lib/avatar";
import { haptic } from "@/lib/haptics";
import { useRipple, useTapGuard } from "@/lib/press";
import { useColors } from "@/lib/theme";

/** What stands at the start of a row. */
export type Lead = {
  size?: number;
  /** A small symbol on its corner (shared, paused). */
  mark?: SFSymbol;
} & (
  | {
      /** A category / account / book icon on its colour. */
      icon: string | null | undefined;
      color: string | null | undefined;
      /** Its first letter stands in for an unknown icon. */
      name?: string;
    }
  | {
      /** Someone's avatar. */
      person: string;
      linked?: boolean;
      face?: Face | null;
      userId?: number | null;
      online?: boolean;
    }
);

/** A touch-and-hold menu item; falsy ones are skipped. */
export type RowAction = {
  title: string;
  icon: SFSymbol;
  destructive?: boolean;
  onPress: () => void;
};

export type ListRowProps = {
  symbol?: SFSymbol;
  lead?: Lead;
  /** Anything else at the start; not in a `RowCard`, which draws natively. */
  left?: ReactNode;
  title: string;
  subtitle?: string | null;
  /** Long texts wrap instead of being cut (settings). */
  wrap?: boolean;
  /** Text at the end. */
  value?: { text: string; color?: string; quiet?: boolean } | null;
  /** Small symbols under `value` (Android only). */
  marks?: SFSymbol[];
  /** A progress bar under the title (Android only). */
  meter?: { value: number; max: number };
  /** A switch at the end; on Android the whole row flips it. */
  toggle?: {
    value: boolean;
    onChange: (on: boolean) => void;
    disabled?: boolean;
  };
  /** Anything else at the end; not in a `RowCard`. */
  right?: ReactNode;
  /** Shows a chevron (iPhone; Material rows have none). */
  href?: boolean;
  onPress?: () => void;
  /** Opens this screen: a plain push. */
  pushHref?: Href;
  /** Opens this screen with the iOS zoom from the row; `onPress` still runs first. */
  zoomHref?: Href;
  onLongPress?: () => void;
  /** Touch and hold: a native menu (needs `pushHref` or `zoomHref`). */
  menu?: (RowAction | null | false | undefined)[];
  menuTitle?: string;
  /** With `menu`: a peek at the screen above it (iPhone). */
  preview?: boolean;
  /** Fly into the opened screen's twin with this id (`Morph`, iPhone). */
  leadMorph?: string;
  titleMorph?: string;
  valueMorph?: string;
  first?: boolean;
  destructive?: boolean;
  dim?: boolean;
};

export function LeadView({ lead }: { lead: Lead }) {
  const c = useColors();
  const size = lead.size ?? 36;
  return (
    <View>
      {"icon" in lead ? (
        <EntityIcon {...lead} size={size} />
      ) : (
        <FaceView
          look={faceLook(lead.face, lead.userId, lead.person)}
          size={size}
          initialsBg={lead.linked ? c.primary : c.border}
          initialsColor={lead.linked ? c.onPrimary : c.foreground}
        />
      )}
      {lead.mark ? (
        <View style={[styles.mark, { backgroundColor: c.card }]}>
          <SymbolView name={lead.mark} size={10} tintColor={c.primary} />
        </View>
      ) : null}
    </View>
  );
}

/** A grouped card of `ListRow`s and nothing else: Android draws the whole
 * card natively (`rows.android.tsx`), so any other child would vanish. */
export function RowCard({ children }: { children: ReactNode }) {
  const c = useColors();
  return (
    <View style={[styles.card, { backgroundColor: c.card }]}>{children}</View>
  );
}

/** A row drawn by React Native: iPhone's, and Android's outside a `RowCard`. */
export function ListRow(props: ListRowProps) {
  const c = useColors();
  const inset = useTextInset();
  const ripple = useRipple();
  // A drag that began on the row (closing the screen, scrolling) isn't a tap.
  const tap = useTapGuard();
  const lead = props.lead ? <LeadView lead={props.lead} /> : null;
  const value = props.value ? (
    <Text
      style={[
        props.value.quiet ? styles.quiet : styles.value,
        {
          color:
            props.value.color ?? (props.value.quiet ? c.muted : c.foreground),
        },
      ]}
    >
      {props.value.text}
    </Text>
  ) : null;

  const body = (pressed: boolean) => (
    <View
      style={[
        styles.row,
        !props.wrap && styles.tall,
        // iPhone tints the pressed row; Android ripples instead.
        pressed && !ripple && { backgroundColor: c.border },
        props.dim && { opacity: 0.55 },
      ]}
    >
      {props.first ? null : <RowDivider left={inset.left} />}
      {props.left ??
        (lead ? (
          props.leadMorph ? (
            <Morph id={props.leadMorph}>{lead}</Morph>
          ) : (
            lead
          )
        ) : props.symbol ? (
          <SymbolView
            name={props.symbol}
            size={22}
            tintColor={props.destructive ? c.expense : c.primary}
          />
        ) : null)}
      <View style={styles.rowText} onLayout={inset.onLayout}>
        <MaybeMorph id={props.titleMorph}>
          <Text
            style={[
              styles.rowTitle,
              { color: props.destructive ? c.expense : c.foreground },
            ]}
            numberOfLines={props.wrap ? undefined : 1}
          >
            {props.title}
          </Text>
        </MaybeMorph>
        {props.subtitle ? (
          <Text
            style={[styles.rowSub, { color: c.muted }]}
            numberOfLines={props.wrap ? undefined : 2}
          >
            {props.subtitle}
          </Text>
        ) : null}
      </View>
      {value ? (
        props.valueMorph ? (
          <Morph id={props.valueMorph}>{value}</Morph>
        ) : (
          value
        )
      ) : null}
      {props.right}
      {props.toggle ? (
        <NativeSwitch {...props.toggle} accessibilityLabel={props.title} />
      ) : null}
      {props.href ? (
        <SymbolView name="chevron.right" size={14} tintColor={c.muted} />
      ) : null}
    </View>
  );

  const menu = props.menu?.filter((a) => !!a);
  const to = props.zoomHref ?? props.pushHref;
  if (menu && to) {
    const pressable = (
      <Pressable
        android_ripple={ripple}
        onPressIn={(e) => {
          tap.onPressIn(e);
          haptic("select");
        }}
        onPress={(e) => {
          if (tap.moved(e)) e.preventDefault();
        }}
      >
        {({ pressed }) => body(pressed)}
      </Pressable>
    );
    return (
      <Link href={to} asChild onPress={props.onPress}>
        <Link.Trigger>
          {props.zoomHref ? (
            <Link.AppleZoom>{pressable}</Link.AppleZoom>
          ) : (
            pressable
          )}
        </Link.Trigger>
        {props.preview ? <Link.Preview /> : null}
        <Link.Menu title={props.menuTitle}>
          {menu.map((a) => (
            <Link.MenuAction key={a.title} {...a} />
          ))}
        </Link.Menu>
      </Link>
    );
  }

  const push = props.pushHref;
  const onPress = push
    ? () => {
        props.onPress?.();
        router.push(push);
      }
    : props.onPress;
  return (
    <ZoomLink href={props.zoomHref} onPress={props.onPress}>
      <Pressable
        android_ripple={ripple}
        onPressIn={tap.onPressIn}
        onPress={(e) => {
          if (tap.moved(e)) e.preventDefault();
          else if (!props.zoomHref) onPress?.();
        }}
        onLongPress={
          props.onLongPress &&
          (() => {
            haptic("medium");
            props.onLongPress?.();
          })
        }
        disabled={!onPress && !props.onLongPress && !props.zoomHref}
        // A row that only holds a control must not hide it from VoiceOver.
        accessible={
          !!onPress || !!props.zoomHref || !(props.right || props.toggle)
        }
      >
        {({ pressed }) => body(pressed)}
      </Pressable>
    </ZoomLink>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 16, overflow: "hidden" },
  mark: {
    position: "absolute",
    right: -3,
    bottom: -3,
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  tall: { minHeight: 52 },
  rowText: { flex: 1, gap: 2 },
  rowTitle: { fontSize: 16 },
  rowSub: { fontSize: 13 },
  value: { fontSize: 15, fontWeight: "600", fontVariant: ["tabular-nums"] },
  quiet: { fontSize: 14 },
});
