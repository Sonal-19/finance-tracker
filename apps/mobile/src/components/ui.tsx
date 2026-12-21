import { type Href, router } from "expo-router";
import {
  type ComponentRef,
  type ReactNode,
  type Ref,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  type TextInputProps,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { FaceView } from "@/components/avatar";
import { MaybeMorph } from "@/components/morph";
import { NativeButton } from "@/components/native/button";
import { SelectMenu } from "@/components/native/select-menu";
import { RowDivider, useTextInset } from "@/components/row-divider";
import { type SFSymbol, SymbolView } from "@/components/symbol";
import { ZoomLink } from "@/components/zoom-link";
import { type Face, faceLook } from "@/lib/avatar";
import { haptic } from "@/lib/haptics";
import { COLORS, hasSymbol, ICON_NAMES, symbolFor } from "@/lib/icons";
import { ANDROID } from "@/lib/platform";
import { rippleClip, useRipple, useTapGuard } from "@/lib/press";
import { useColors } from "@/lib/theme";

/**
 * A category / account / book icon on its colour, like the web's. With no
 * known icon and a `name`, its first letter instead of a plain dot.
 */
export function EntityIcon(props: {
  icon?: string | null;
  color?: string | null;
  size?: number;
  name?: string;
}) {
  const c = useColors();
  const size = props.size ?? 36;
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: props.color ?? c.border,
      }}
    >
      {!hasSymbol(props.icon) && props.name?.trim() ? (
        <Text
          style={{ color: "#fff", fontWeight: "700", fontSize: size * 0.42 }}
        >
          {props.name.trim().slice(0, 1).toUpperCase()}
        </Text>
      ) : (
        <SymbolView
          name={symbolFor(props.icon)}
          size={size * 0.5}
          tintColor="#fff"
        />
      )}
    </View>
  );
}

/** Someone's avatar: their own photo or emoji when they're on SpentOwl and
 * set one (`face`, with their `userId` for the photo), else initials,
 * filled when they're on SpentOwl. */
export function Avatar(props: {
  name: string;
  linked?: boolean;
  size?: number;
  face?: Face | null;
  userId?: number | null;
}) {
  const c = useColors();
  return (
    <FaceView
      look={faceLook(props.face, props.userId, props.name)}
      size={props.size ?? 36}
      initialsBg={props.linked ? c.primary : c.border}
      initialsColor={props.linked ? c.onPrimary : c.foreground}
    />
  );
}

/** Grey caps label above a grouped card. */
export function SectionLabel({ children }: { children: ReactNode }) {
  const c = useColors();
  return <Text style={[styles.section, { color: c.muted }]}>{children}</Text>;
}

/** iOS inset-grouped card. Rows inside draw their own hairlines. */
export function Card({ children }: { children: ReactNode }) {
  const c = useColors();
  return (
    <View style={[styles.card, { backgroundColor: c.card }]}>{children}</View>
  );
}

export function ListRow(props: {
  left?: ReactNode;
  symbol?: SFSymbol;
  title: string;
  subtitle?: string | null;
  right?: ReactNode;
  /** Shows a chevron. */
  href?: boolean;
  onPress?: () => void;
  /** Opens this screen with the iOS zoom from the row; `onPress` still runs first. */
  zoomHref?: Href;
  onLongPress?: () => void;
  /** Flies into the opened screen's `PageTitle` with this id. */
  titleMorph?: string;
  first?: boolean;
  destructive?: boolean;
  dim?: boolean;
}) {
  const c = useColors();
  const inset = useTextInset();
  const ripple = useRipple();
  // A drag that began on the row (closing the screen, scrolling) isn't a tap.
  const tap = useTapGuard();
  return (
    <ZoomLink href={props.zoomHref} onPress={props.onPress}>
      <Pressable
        android_ripple={ripple}
        onPressIn={tap.onPressIn}
        onPress={(e) => {
          if (tap.moved(e)) e.preventDefault();
          else if (!props.zoomHref) props.onPress?.();
        }}
        onLongPress={
          props.onLongPress &&
          (() => {
            haptic("medium");
            props.onLongPress?.();
          })
        }
        disabled={!props.onPress && !props.onLongPress && !props.zoomHref}
      >
        {({ pressed }) => (
          <View
            style={[
              styles.row,
              // iPhone tints the pressed row; Android ripples instead.
              pressed && !ripple && { backgroundColor: c.border },
              props.dim && { opacity: 0.55 },
            ]}
          >
            {props.first ? null : <RowDivider left={inset.left} />}
            {props.left ??
              (props.symbol ? (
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
                  numberOfLines={1}
                >
                  {props.title}
                </Text>
              </MaybeMorph>
              {props.subtitle ? (
                <Text
                  style={[styles.rowSub, { color: c.muted }]}
                  numberOfLines={2}
                >
                  {props.subtitle}
                </Text>
              ) : null}
            </View>
            {props.right}
            {props.href ? (
              <SymbolView name="chevron.right" size={14} tintColor={c.muted} />
            ) : null}
          </View>
        )}
      </Pressable>
    </ZoomLink>
  );
}

/** A labelled text field inside a card. */
/** A labelled text field. `error` (after a save with it missing) turns the
 * label red and says what's needed under it; `ref` lets the form focus it. */
export function Field(
  props: TextInputProps & {
    label: string;
    ref?: Ref<ComponentRef<typeof TextInput>>;
    error?: string | null;
  },
) {
  const c = useColors();
  const { label, style, error, ...rest } = props;
  return (
    <View style={styles.field}>
      <Text style={[styles.fieldLabel, { color: error ? c.expense : c.muted }]}>
        {label}
      </Text>
      <TextInput
        placeholderTextColor={c.muted}
        accessibilityHint={error ?? undefined}
        {...rest}
        style={[styles.fieldInput, { color: c.foreground }, style]}
      />
      {error ? (
        <Text style={[styles.fieldError, { color: c.expense }]}>{error}</Text>
      ) : null}
    </View>
  );
}

/** A form row: label on the left, a native iOS dropdown menu on the right
 * (for short lists like payment methods and books). */
export function MenuRow(props: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
  /** A last "New …" item that runs this instead of choosing (e.g. opens
   * the form for a new payment method, which is picked on save). */
  create?: { label: string; onPress: () => void };
}) {
  const c = useColors();
  // The native menu shows whatever was tapped; re-mount it after "New …" so
  // it goes back to showing the real choice.
  const [nonce, setNonce] = useState(0);
  const options = props.create
    ? [...props.options, { value: NEW, label: `+ ${props.create.label}` }]
    : props.options;
  return (
    <View style={styles.menuRow}>
      <Text style={{ color: c.foreground, fontSize: 16 }}>{props.label}</Text>
      <SelectMenu
        key={nonce}
        value={props.value}
        options={options}
        onChange={(v) => {
          if (v !== NEW) return props.onChange(v);
          setNonce((n) => n + 1);
          props.create?.onPress();
        }}
      />
    </View>
  );
}
const NEW = "__new__";

/**
 * The top of a form sheet. iOS: Cancel · Title · Save. Android: a Material
 * full-screen dialog bar (✕, title, Save pill) clear of the status bar: the
 * sheet opens at full height there and starts under it.
 * Without `onSave` there is no Save (the form has its own button).
 */
export function SheetHeader(props: {
  title: string;
  canSave?: boolean;
  saving?: boolean;
  onSave?: () => void;
  /** Next to the title (e.g. a scan button). */
  accessory?: ReactNode;
  /** Instead of going back (Cancel on iOS, ✕ on Android). */
  onClose?: () => void;
}) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  // Android sheets open either below the status bar or (full height, with
  // no keyboard) under it: pad only by what the bar actually covers. The
  // view's own top doesn't move with its padding; measured when laid out and
  // once the sheet has slid in, not on scroll.
  const bar = useRef<ComponentRef<typeof View>>(null);
  const [overlap, setOverlap] = useState(0);
  const top = insets.top;
  const measure = useCallback(
    () =>
      bar.current?.measureInWindow((_x, y) =>
        setOverlap(Math.max(0, Math.round(top - y))),
      ),
    [top],
  );
  useEffect(() => {
    if (!ANDROID) return;
    const t = setTimeout(measure, 450);
    return () => clearTimeout(t);
  }, [measure]);
  const canSave = props.canSave ?? true;
  const save = props.onSave ? (
    <NativeButton
      label="Save"
      size="small"
      busy={props.saving}
      disabled={!canSave}
      onPress={props.onSave}
    />
  ) : null;

  if (ANDROID)
    return (
      <View
        ref={bar}
        onLayout={measure}
        style={[styles.mHeader, { paddingTop: overlap }]}
      >
        {/* Material bottom-sheet drag handle; drag down, Back or the scrim
            closes the sheet. */}
        <View style={[styles.mHandle, { backgroundColor: c.muted }]} />
        <View style={styles.mRow}>
          {/* Not everyone knows a sheet drags away: an explicit way out. */}
          <Pressable
            hitSlop={12}
            onPress={() => (props.onClose ?? router.back)()}
            accessibilityRole="button"
            accessibilityLabel="Close"
            android_ripple={{ color: c.border, borderless: true, radius: 22 }}
            style={styles.mClose}
          >
            <SymbolView name="xmark" size={24} tintColor={c.foreground} />
          </Pressable>
          <View style={styles.mTitleRow}>
            <Text
              style={[styles.mTitle, { color: c.foreground }]}
              numberOfLines={1}
              accessibilityRole="header"
            >
              {props.title}
            </Text>
            {props.accessory}
          </View>
          {save}
        </View>
      </View>
    );

  // iOS 26 sheet bar: a glass ✕ and a prominent ✓, like the add sheet's.
  return (
    <View style={styles.header}>
      <NativeButton
        label="Cancel"
        symbol="xmark"
        iconOnly
        variant="glass"
        color={c.foreground}
        onPress={() => (props.onClose ?? router.back)()}
      />
      <View style={styles.titleRow}>
        <Text
          style={[styles.headerTitle, { color: c.foreground }]}
          numberOfLines={1}
          accessibilityRole="header"
        >
          {props.title}
        </Text>
        {props.accessory}
      </View>
      {props.onSave ? (
        <NativeButton
          label="Save"
          symbol="checkmark"
          iconOnly
          busy={props.saving}
          disabled={!canSave}
          onPress={props.onSave}
        />
      ) : (
        <View style={styles.headerSpacer} />
      )}
    </View>
  );
}

export function ColorPicker(props: {
  value: string;
  onChange: (color: string) => void;
}) {
  const c = useColors();
  const ripple = useRipple();
  return (
    <View style={styles.swatches}>
      {COLORS.map((color) => {
        const on = color.toLowerCase() === props.value.toLowerCase();
        return (
          <Pressable
            android_ripple={ripple}
            key={color}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            accessibilityLabel={`Colour ${color}`}
            onPress={() => {
              haptic("select");
              props.onChange(color);
            }}
            style={[
              rippleClip,
              styles.swatch,
              { backgroundColor: color },
              on && { borderColor: c.foreground, borderWidth: 3 },
            ]}
          />
        );
      })}
    </View>
  );
}

export function IconPicker(props: {
  value: string;
  color: string;
  icons?: readonly string[];
  onChange: (icon: string) => void;
}) {
  const c = useColors();
  const ripple = useRipple();
  const all = props.icons ?? ICON_NAMES;
  // The current icon first, so an edit shows it without scrolling. Frozen
  // at the first tap so picking doesn't reshuffle the row.
  const [frozen, setFrozen] = useState<string | null>(null);
  const first = frozen ?? props.value;
  const order =
    first && all.includes(first)
      ? [first, ...all.filter((i) => i !== first)]
      : all;
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.icons}
    >
      {order.map((icon) => {
        const on = icon === props.value;
        return (
          <Pressable
            android_ripple={ripple}
            key={icon}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            accessibilityLabel={icon.replace(/-/g, " ")}
            onPress={() => {
              haptic("select");
              setFrozen(first);
              props.onChange(icon);
            }}
            style={[
              rippleClip,
              styles.iconCell,
              { backgroundColor: on ? props.color : c.card },
            ]}
          >
            <SymbolView
              name={symbolFor(icon)}
              size={20}
              tintColor={on ? "#fff" : c.foreground}
            />
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** Centred grey text for loading / empty / error states. */
export function Empty({ children }: { children: ReactNode }) {
  const c = useColors();
  return <Text style={[styles.empty, { color: c.muted }]}>{children}</Text>;
}

/** A thin progress bar (budgets). Turns expense-orange past 100%. */
export function Meter({ value, max }: { value: number; max: number }) {
  const c = useColors();
  const ratio = max > 0 ? value / max : 0;
  return (
    <View style={[styles.meter, { backgroundColor: c.border }]}>
      <View
        style={{
          width: `${Math.min(100, ratio * 100)}%`,
          height: "100%",
          borderRadius: 3,
          backgroundColor:
            ratio > 1 ? c.expense : ratio > 0.85 ? "#eab308" : c.income,
        }}
      />
    </View>
  );
}

export const ui = StyleSheet.create({
  screen: { padding: 16, gap: 10, paddingBottom: 60 },
  sheet: { padding: 20, paddingTop: 22, gap: 12, paddingBottom: 60 },
});

const styles = StyleSheet.create({
  menuRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingLeft: 16,
    paddingRight: 8,
    minHeight: 50,
  },
  section: { fontSize: 13, fontWeight: "600", marginTop: 12, marginLeft: 4 },
  card: { borderRadius: 16, overflow: "hidden" },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingHorizontal: 16,
    paddingVertical: 12,
    minHeight: 52,
  },
  rowText: { flex: 1, gap: 2 },
  rowTitle: { fontSize: 16 },
  rowSub: { fontSize: 13 },
  field: { paddingHorizontal: 16, paddingVertical: 10, gap: 4 },
  fieldError: { fontSize: 13, marginTop: 4 },
  fieldLabel: { fontSize: 12, fontWeight: "600" },
  fieldInput: { fontSize: 17, paddingVertical: 2 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 4,
    paddingBottom: 6,
  },
  headerTitle: { fontSize: 17, fontWeight: "600" },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  headerSpacer: { width: 48 },
  mHeader: { marginTop: -14, marginBottom: 2 },
  mHandle: {
    alignSelf: "center",
    width: 32,
    height: 4,
    borderRadius: 2,
    opacity: 0.5,
    marginBottom: 14,
  },
  mRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 44,
  },
  mTitleRow: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  mTitle: { fontSize: 22, fontWeight: "500", flexShrink: 1 },
  mClose: {
    width: 40,
    height: 40,
    marginLeft: -8,
    alignItems: "center",
    justifyContent: "center",
  },
  swatches: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  swatch: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderColor: "transparent",
  },
  icons: { gap: 8, paddingVertical: 2 },
  iconCell: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  empty: { padding: 32, textAlign: "center" },
  meter: { height: 6, borderRadius: 3, overflow: "hidden" },
});
