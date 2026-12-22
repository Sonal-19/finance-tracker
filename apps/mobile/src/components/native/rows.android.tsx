import { onColor } from "$/lib/utils/theme";
import { requireNativeView } from "expo";
import { router } from "expo-router";
import { Children, createContext, type ReactNode, use } from "react";
import {
  type NativeSyntheticEvent,
  PixelRatio,
  type ViewProps,
} from "react-native";

import { DEFAULT_FACE } from "@/components/avatar";
import type { SFSymbol } from "@/components/symbol";
import { faceLook } from "@/lib/avatar";
import { glyphFor } from "@/lib/glyph";
import { haptic } from "@/lib/haptics";
import { hasSymbol, symbolFor } from "@/lib/icons";
import { meterLook } from "@/lib/meter";
import { type Palette, useColors } from "@/lib/theme";

import type {
  ActionSpec,
  LeadSpec,
  ListPalette,
  RowSpec,
} from "../../../modules/ft-native";
import {
  type Lead,
  ListRow as BaseRow,
  type ListRowProps,
  type RowAction,
} from "./rows-base";

export type { Lead, ListRowProps, RowAction } from "./rows-base";

const ListHost = requireNativeView<ViewProps & { palette: ListPalette }>(
  "FtList",
  "ListHostView",
);
const RowView = requireNativeView<{
  spec: RowSpec;
  onRowPress?: () => void;
  onRowLongPress?: () => void;
  onRowToggle?: (e: NativeSyntheticEvent<{ value: boolean }>) => void;
  onRowAction?: (e: NativeSyntheticEvent<{ key: string }>) => void;
}>("FtList", "RowView");

/** Material's gap between segmented rows, and a two-line row's height. */
const GAP = 2;
const ROW_H = 72;

const InRowCard = createContext(false);

/**
 * A group of rows as one Compose view (modules/ft-native/android/…/list):
 * Material 3 segmented list items with the system ripple, switches and
 * menus. Each child renders one `NativeRow` and no other view.
 */
export function RowCard({ children }: { children: ReactNode }) {
  const c = useColors();
  const n = Children.toArray(children).length;
  // Compose reports the real height once it has measured; this one only
  // keeps what's below from jumping on the first frame.
  const height =
    n * ROW_H * Math.max(1, PixelRatio.getFontScale()) + (n - 1) * GAP;
  if (!n) return null;
  return (
    <InRowCard value>
      <ListHost
        style={{ height }}
        palette={{
          dark: c.dark,
          card: c.card,
          surface: c.surface,
          foreground: c.foreground,
          muted: c.muted,
          primary: c.primary,
          onPrimary: c.onPrimary,
          accent: c.accent,
          accentText: c.accentText,
          destructive: c.destructive,
        }}
      >
        {children}
      </ListHost>
    </InRowCard>
  );
}

/** A swipe: slide the row past a point and let go. */
export type RowSwipe = RowAction & { background: string; tint: string };

/** One row of a `RowCard`, from data. `ListRow` for the usual ones. */
export function NativeRow(props: {
  spec: RowSpec;
  onPress?: () => void;
  onLongPress?: () => void;
  onToggle?: (on: boolean) => void;
  menu?: RowAction[];
  swipeStart?: RowSwipe | null;
  swipeEnd?: RowSwipe | null;
}) {
  const { menu = [], swipeStart, swipeEnd } = props;
  const swipe = (key: string, s?: RowSwipe | null): ActionSpec | undefined =>
    s
      ? {
          key,
          label: s.title,
          glyph: glyphOf(s.icon),
          background: s.background,
          tint: s.tint,
        }
      : undefined;
  return (
    <RowView
      spec={{
        ...props.spec,
        pressable: !!props.onPress,
        holdable: !!props.onLongPress,
        menu: menu.map((a, i) => ({
          key: String(i),
          label: a.title,
          glyph: glyphOf(a.icon),
          destructive: a.destructive,
        })),
        swipeStart: swipe("start", swipeStart),
        swipeEnd: swipe("end", swipeEnd),
      }}
      onRowPress={() => {
        haptic("select");
        props.onPress?.();
      }}
      onRowLongPress={props.onLongPress}
      onRowToggle={(e) => {
        haptic("select");
        props.onToggle?.(e.nativeEvent.value);
      }}
      onRowAction={(e) => {
        const { key } = e.nativeEvent;
        if (key === "start") swipeStart?.onPress();
        else if (key === "end") swipeEnd?.onPress();
        else menu[Number(key)]?.onPress();
      }}
    />
  );
}

export const glyphOf = (sf: SFSymbol) => glyphFor(sf)?.char;

/** The circle at a row's start, as data. */
export function leadSpec(lead: Lead, c: Palette): LeadSpec {
  const mark = lead.mark && glyphOf(lead.mark);
  if ("icon" in lead) {
    const letter = !hasSymbol(lead.icon) && lead.name?.trim();
    return {
      mark,
      background: lead.color ?? c.border,
      tint: "#ffffff",
      size: lead.size,
      ...(letter
        ? { text: letter.slice(0, 1).toUpperCase() }
        : { glyph: glyphOf(symbolFor(lead.icon)) }),
    };
  }
  const look = faceLook(lead.face, lead.userId, lead.person);
  const base = {
    mark,
    size: lead.size,
    dot: lead.online ? "#22c55e" : undefined,
  };
  if (look.kind === "photo")
    return {
      ...base,
      photo: look.source.uri,
      photoHeaders: look.source.headers as Record<string, string>,
      background: c.border,
    };
  if (look.kind === "emoji" || !look.initials.trim())
    return {
      ...base,
      text: look.kind === "emoji" ? look.emoji : DEFAULT_FACE,
      textScale: 0.56,
      background: (look.kind === "emoji" && look.bg) || c.primary,
    };
  const background = lead.linked ? c.primary : c.border;
  return {
    ...base,
    text: look.initials,
    background,
    tint: lead.linked ? c.onPrimary : onColor(background),
  };
}

/** A settings-style row; in a `RowCard` it's a native Material list item. */
export function ListRow(props: ListRowProps) {
  const c = useColors();
  if (!use(InRowCard)) return <BaseRow {...props} />;
  const to = props.zoomHref ?? props.pushHref;
  const press =
    to || props.onPress
      ? () => {
          props.onPress?.();
          if (to) router.push(to);
        }
      : undefined;
  const meter = props.meter && meterLook(props.meter.value, props.meter.max, c);
  const glyph = props.symbol && glyphFor(props.symbol);
  return (
    <NativeRow
      spec={{
        title: props.title,
        titleColor: props.destructive ? c.destructive : undefined,
        subtitle: props.subtitle || undefined,
        subtitleLines: props.wrap ? 4 : 2,
        lead: props.lead
          ? leadSpec(props.lead, c)
          : glyph
            ? {
                glyph: glyph.char,
                filled: glyph.filled,
                ...(props.destructive
                  ? { tint: c.destructive, background: c.surface }
                  : null),
              }
            : undefined,
        value: props.value
          ? {
              text: props.value.text,
              color:
                props.value.color ??
                (props.value.quiet ? c.muted : c.foreground),
              strong: !props.value.quiet,
              glyphs: props.marks?.map(glyphOf).join(""),
            }
          : undefined,
        toggle: props.toggle && {
          on: props.toggle.value,
          enabled: !props.toggle.disabled,
        },
        meter: meter && { progress: meter.ratio, color: meter.color },
        dim: props.dim,
      }}
      onPress={press}
      onLongPress={props.onLongPress}
      onToggle={props.toggle?.onChange}
      menu={props.menu?.filter((a) => !!a)}
    />
  );
}
