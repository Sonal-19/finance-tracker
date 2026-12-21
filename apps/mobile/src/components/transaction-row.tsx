import { router } from "expo-router";
import { useEffect, useRef } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Swipeable, {
  type SwipeableMethods,
} from "react-native-gesture-handler/ReanimatedSwipeable";
import Animated, {
  type SharedValue,
  useAnimatedStyle,
} from "react-native-reanimated";

import { HintBubble } from "@/components/hint-bubble";
import { Link } from "@/components/menu-link";
import { Morph, txnMorph } from "@/components/morph";
import { SymbolView } from "@/components/symbol";
import { EntityIcon } from "@/components/ui";
import { confirmDelete } from "@/lib/actions";
import { copyText } from "@/lib/clipboard";
import { formatDay, formatSignedAmount } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { useHint } from "@/lib/hints";
import { ANDROID } from "@/lib/platform";
import { usePrefs } from "@/lib/prefs";
import { pressedStyle, rippleClip, useRipple } from "@/lib/press";
import { type Txn, useDeleteTransaction } from "@/lib/queries";
import { isGuest } from "@/lib/session";
import { useColors } from "@/lib/theme";

const ACTION_W = 76;
/** How far a finger must go sideways before the row starts to slide. On
 * Android the list's own scroll claims a drag after 8 dp; at the default
 * 10 a slightly slanted vertical drag went to the row instead and the
 * screen stopped scrolling mid-flick. */
const DRAG_OFFSET = ANDROID ? 24 : 10;

function Body({ txn }: { txn: Txn }) {
  const c = useColors();
  const credit = txn.type === "credit";
  return (
    <View style={[styles.row, { backgroundColor: c.card }]}>
      {/* Same icon as the transaction screen, so the zoom lines up. */}
      <EntityIcon
        icon={txn.category.icon}
        name={txn.category.name}
        color={txn.category.color ?? c.border}
        size={40}
      />
      <View style={styles.middle}>
        <Text style={[styles.title, { color: c.foreground }]} numberOfLines={1}>
          {txn.note || txn.category.name}
        </Text>
        <Text style={[styles.meta, { color: c.muted }]} numberOfLines={1}>
          {(txn as { _sync?: string })._sync ? "Waiting to sync · " : ""}
          {formatDay(txn.date)} · {txn.category.name} · {txn.account.name}
        </Text>
      </View>
      <View style={styles.marks}>
        {txn.splitId || txn.sharedSplitId ? (
          <SymbolView name="person.2.fill" size={12} tintColor={c.muted} />
        ) : null}
        {txn.attachmentCount ? (
          <SymbolView name="paperclip" size={12} tintColor={c.muted} />
        ) : null}
      </View>
      <Text
        style={[styles.amount, { color: credit ? c.income : c.expense }]}
        numberOfLines={1}
      >
        {formatSignedAmount(txn.amount, txn.type)}
      </Text>
    </View>
  );
}

/** Height of a `ListBody` row (the iPhone's native list). The system's
 * swipe buttons are circles only from about this height; shorter rows get
 * squashed pills. */
export const LIST_ROW_H = 88;

/**
 * The iPhone list's row, laid out like a Notes row: title and amount,
 * then date · category, then the payment method with its marks (bill
 * photos, split). A hairline under the text separates it from the next
 * row, as in a system inset list.
 */
function ListBody({
  txn,
  first,
  last,
}: {
  txn: Txn;
  first: boolean;
  last: boolean;
}) {
  const c = useColors();
  const credit = txn.type === "credit";
  const files = txn.attachmentCount ?? 0;
  return (
    <View
      style={[
        styles.listRow,
        { backgroundColor: c.card },
        first && styles.top,
        last && styles.bottom,
      ]}
    >
      <Morph id={txnMorph(txn.id, "icon")}>
        <EntityIcon
          icon={txn.category.icon}
          name={txn.category.name}
          color={txn.category.color ?? c.border}
          size={44}
        />
      </Morph>
      <View
        style={[
          styles.listText,
          !last && {
            borderBottomWidth: StyleSheet.hairlineWidth,
            borderBottomColor: c.separator,
          },
        ]}
      >
        <View style={styles.line}>
          {/* Boxes hug their text so the flyer starts where the words are. */}
          <Morph id={txnMorph(txn.id, "title")} style={styles.hug}>
            <Text
              style={[styles.title, { color: c.foreground }]}
              numberOfLines={1}
            >
              {txn.note || txn.category.name}
            </Text>
          </Morph>
          <Morph id={txnMorph(txn.id, "amount")}>
            <Text
              style={[styles.amount, { color: credit ? c.income : c.expense }]}
              numberOfLines={1}
            >
              {formatSignedAmount(txn.amount, txn.type)}
            </Text>
          </Morph>
        </View>
        <Morph id={txnMorph(txn.id, "meta")} style={styles.hugLine}>
          <Text style={[styles.meta, { color: c.muted }]} numberOfLines={1}>
            {(txn as { _sync?: string })._sync ? "Waiting to sync · " : ""}
            {formatDay(txn.date)} · {txn.category.name}
          </Text>
        </Morph>
        <View style={styles.line}>
          <SymbolView name="creditcard" size={12} tintColor={c.muted} />
          <Text
            style={[styles.small, styles.grow, { color: c.muted }]}
            numberOfLines={1}
          >
            {txn.account.name}
          </Text>
          {txn.splitId || txn.sharedSplitId ? (
            <SymbolView name="person.2.fill" size={12} tintColor={c.muted} />
          ) : null}
          {files ? (
            <>
              <SymbolView name="paperclip" size={12} tintColor={c.muted} />
              <Text style={[styles.small, { color: c.muted }]}>{files}</Text>
            </>
          ) : null}
        </View>
      </View>
    </View>
  );
}

/** A swipe button that grows in as the row slides. */
function SwipeAction(props: {
  label: string;
  color: string;
  textColor: string;
  progress: SharedValue<number>;
  onPress: () => void;
}) {
  const ripple = useRipple();
  const style = useAnimatedStyle(() => ({
    opacity: Math.min(1, props.progress.value * 1.5),
    transform: [{ scale: 0.7 + Math.min(1, props.progress.value) * 0.3 }],
  }));
  // Hidden until a swipe starts, so a lifted row (long press) shows nothing behind it.
  const shell = useAnimatedStyle(() => ({
    opacity: props.progress.value > 0.01 ? 1 : 0,
  }));
  return (
    <Animated.View style={shell}>
      <Pressable
        android_ripple={ripple}
        onPress={props.onPress}
        style={[rippleClip, styles.action, { backgroundColor: props.color }]}
        accessibilityRole="button"
        accessibilityLabel={props.label}
      >
        <Animated.Text
          style={[styles.actionText, { color: props.textColor }, style]}
        >
          {props.label}
        </Animated.Text>
      </Pressable>
    </Animated.View>
  );
}

/** What a transaction row can do, shared by the swipe, the menu and the
 * native list (`components/txns/txn-list.tsx`). */
export function useTxnActions(txn: Txn) {
  const del = useDeleteTransaction();
  const edit = () =>
    txn.splitId
      ? router.push(`/bill?id=${txn.splitId}`)
      : router.push({ pathname: "/add", params: { id: txn.id } });
  // An expense recorded alone can become a bill shared with people.
  const canSplit =
    txn.type === "debit" && !txn.splitId && !txn.sharedSplitId && !isGuest();
  const duplicate = () =>
    router.push({ pathname: "/add", params: { copy: txn.id } });
  // A split's own share goes with the bill: open it instead.
  const remove = () =>
    txn.splitId ? edit() : confirmDelete(txn.id, (id) => del.mutate(id));
  const share = () => router.push(`/share-card?txn=${txn.id}`);
  const copyAmount = () => {
    copyText((txn.amount / 100).toFixed(2));
    haptic("success");
  };
  return { edit, duplicate, remove, share, copyAmount, canSplit };
}

/**
 * The row itself: tap opens the transaction (on iOS it grows out of the
 * row, zoom transition), touch and hold shows its preview and menu.
 */
export function TxnLink({
  txn,
  list,
}: {
  txn: Txn;
  /** In the iPhone's native list: the taller Notes-style row. `first` /
   * `last` round its group's corners; `last` leaves off the separator. */
  list?: { first: boolean; last: boolean };
}) {
  const { edit, duplicate, remove, share, copyAmount, canSplit } =
    useTxnActions(txn);
  // In the iPhone's native list a swipe belongs to the list, but React
  // Native still sees the lift as a tap: a finger that went sideways
  // doesn't open the transaction (the link skips a prevented press).
  const downX = useRef(0);
  const ripple = useRipple();
  return (
    <Link href={`/transaction/${txn.id}`} asChild>
      <Link.Trigger>
        {/* iOS: the detail screen grows out of this row and shrinks back
            into it (zoom transition); a plain push elsewhere. */}
        <Link.AppleZoom>
          <Pressable
            android_ripple={ripple}
            onPressIn={(e) => {
              downX.current = e.nativeEvent.pageX;
              haptic("select");
            }}
            onPress={(e) => {
              if (Math.abs(e.nativeEvent.pageX - downX.current) > 10)
                e.preventDefault();
            }}
            style={({ pressed }) => [styles.full, pressedStyle(pressed)]}
          >
            {list ? (
              <ListBody txn={txn} first={list.first} last={list.last} />
            ) : (
              <Body txn={txn} />
            )}
          </Pressable>
        </Link.AppleZoom>
      </Link.Trigger>
      <Link.Preview />
      <Link.Menu>
        <Link.MenuAction
          title={txn.splitId ? "Open bill" : "Edit"}
          icon={txn.splitId ? "person.2" : "pencil"}
          onPress={edit}
        />
        {canSplit ? (
          <Link.MenuAction
            title="Split with people"
            icon="person.2.badge.plus"
            onPress={() => router.push(`/bill?fromTxn=${txn.id}`)}
          />
        ) : null}
        <Link.MenuAction
          title="Duplicate"
          icon="plus.square.on.square"
          onPress={duplicate}
        />
        <Link.MenuAction
          title="Copy amount"
          icon="doc.on.doc"
          onPress={copyAmount}
        />
        <Link.MenuAction
          title="Share"
          icon="square.and.arrow.up"
          onPress={share}
        />
        {txn.splitId ? null : (
          <Link.MenuAction
            title="Delete"
            icon="trash"
            destructive
            onPress={remove}
          />
        )}
      </Link.Menu>
    </Link>
  );
}

/**
 * A transaction in a list.
 * - Tap: opens it.
 * - Long press: native preview of the transaction + menu (iOS context menu).
 * - Swipe left: Delete; swipe right: Edit / Duplicate. A swipe only reveals
 *   the buttons (with a tick of haptics), it never acts by itself — same
 *   rule as the web's ActionRow.
 */
export function TransactionRow({ txn }: { txn: Txn }) {
  const c = useColors();
  const swipe = usePrefs((s) => s.swipe);
  const ref = useRef<SwipeableMethods>(null);
  const hint = useHint("txn-swipe", swipe);

  // First time on this phone: the first row shows what a swipe does by
  // sliding open each way and back, with a caption.
  useEffect(() => {
    if (!hint.show) return;
    const steps: [number, () => void][] = [
      [700, () => ref.current?.openLeft()],
      [1900, () => ref.current?.close()],
      [2500, () => ref.current?.openRight()],
      [3700, () => ref.current?.close()],
      [4600, hint.done],
    ];
    const timers = steps.map(([ms, fn]) => setTimeout(fn, ms));
    return () => timers.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hint.show]);

  const { edit, duplicate, remove } = useTxnActions(txn);
  const after = (fn: () => void) => () => {
    haptic("tap");
    ref.current?.close();
    fn();
  };

  const link = <TxnLink txn={txn} />;

  if (!swipe) return link;

  const row = (
    <Swipeable
      ref={ref}
      friction={1.6}
      dragOffsetFromLeft={DRAG_OFFSET}
      dragOffsetFromRight={-DRAG_OFFSET}
      overshootFriction={8}
      leftThreshold={ACTION_W / 2}
      rightThreshold={ACTION_W / 2}
      onSwipeableWillOpen={() => haptic("medium")}
      containerStyle={[styles.clip, { backgroundColor: c.background }]}
      renderLeftActions={(progress) => (
        <View style={styles.actions}>
          <SwipeAction
            label="Edit"
            color={c.primary}
            textColor={c.onPrimary}
            progress={progress}
            onPress={after(edit)}
          />
          <SwipeAction
            label="Copy"
            color={c.muted}
            textColor={c.background}
            progress={progress}
            onPress={after(duplicate)}
          />
        </View>
      )}
      renderRightActions={(progress) => (
        <View style={styles.actions}>
          <SwipeAction
            label="Delete"
            color={c.destructive}
            textColor={c.onDestructive}
            progress={progress}
            onPress={after(remove)}
          />
        </View>
      )}
    >
      {link}
    </Swipeable>
  );
  return hint.show ? (
    <>
      {row}
      <HintBubble text="Swipe right to edit, left to delete" />
    </>
  ) : (
    row
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  full: { width: "100%" },
  middle: { flex: 1, gap: 2 },
  marks: { flexDirection: "row", gap: 4, alignItems: "center" },
  title: { fontSize: 16, fontWeight: "600" },
  meta: { fontSize: 13 },
  amount: { fontSize: 16, fontWeight: "600", fontVariant: ["tabular-nums"] },
  clip: { overflow: "hidden" },
  listRow: {
    height: LIST_ROW_H,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingLeft: 16,
  },
  listText: {
    flex: 1,
    alignSelf: "stretch",
    justifyContent: "center",
    gap: 3,
    // A margin, not padding: the separator (this view's bottom border)
    // stops short of the card's right edge, as in Notes.
    marginRight: 16,
  },
  line: { flexDirection: "row", alignItems: "center", gap: 5 },
  grow: { flex: 1 },
  /** Shrinks with a long title, pushes the amount to the end. */
  hug: { flexShrink: 1, marginRight: "auto" },
  /** A line of its own, as wide as its text. */
  hugLine: { alignSelf: "flex-start", maxWidth: "100%" },
  top: { borderTopLeftRadius: 20, borderTopRightRadius: 20 },
  bottom: { borderBottomLeftRadius: 20, borderBottomRightRadius: 20 },
  small: { fontSize: 13 },
  actions: { flexDirection: "row" },
  action: {
    flex: 1,
    width: ACTION_W,
    alignItems: "center",
    justifyContent: "center",
  },
  actionText: { fontWeight: "700", fontSize: 14 },
});
