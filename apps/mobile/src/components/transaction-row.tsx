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
import { SymbolView } from "@/components/symbol";
import { confirmDelete } from "@/lib/actions";
import { copyText } from "@/lib/clipboard";
import { formatDay, formatSignedAmount } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { useHint } from "@/lib/hints";
import { usePrefs } from "@/lib/prefs";
import { type Txn, useDeleteTransaction } from "@/lib/queries";
import { isGuest } from "@/lib/session";
import { useColors } from "@/lib/theme";

const ACTION_W = 76;

function Body({ txn }: { txn: Txn }) {
  const c = useColors();
  const credit = txn.type === "credit";
  return (
    <View style={[styles.row, { backgroundColor: c.card }]}>
      <View
        style={[
          styles.icon,
          { backgroundColor: txn.category.color ?? c.border },
        ]}
      >
        <Text style={styles.iconText}>
          {txn.category.name.slice(0, 1).toUpperCase()}
        </Text>
      </View>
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

/** A swipe button that grows in as the row slides. */
function SwipeAction(props: {
  label: string;
  color: string;
  textColor: string;
  progress: SharedValue<number>;
  onPress: () => void;
}) {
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
        onPress={props.onPress}
        style={[styles.action, { backgroundColor: props.color }]}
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
  const del = useDeleteTransaction();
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
  const after = (fn: () => void) => () => {
    haptic("tap");
    ref.current?.close();
    fn();
  };

  const link = (
    <Link href={`/transaction/${txn.id}`} asChild>
      <Link.Trigger>
        {/* iOS: the detail screen grows out of this row and shrinks back
            into it (zoom transition); a plain push elsewhere. */}
        <Link.AppleZoom>
          <Pressable
            onPressIn={() => haptic("select")}
            style={({ pressed }) => [styles.full, pressed && styles.pressed]}
          >
            <Body txn={txn} />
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
          onPress={() => {
            copyText((txn.amount / 100).toFixed(2));
            haptic("success");
          }}
        />
        <Link.MenuAction
          title="Share"
          icon="square.and.arrow.up"
          onPress={() => router.push(`/share-card?txn=${txn.id}`)}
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

  if (!swipe) return link;

  const row = (
    <Swipeable
      ref={ref}
      friction={1.6}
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
  pressed: { opacity: 0.6 },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  iconText: { color: "#fff", fontWeight: "700", fontSize: 17 },
  middle: { flex: 1, gap: 2 },
  marks: { flexDirection: "row", gap: 4, alignItems: "center" },
  title: { fontSize: 16, fontWeight: "600" },
  meta: { fontSize: 13 },
  amount: { fontSize: 16, fontWeight: "600", fontVariant: ["tabular-nums"] },
  clip: { overflow: "hidden" },
  actions: { flexDirection: "row" },
  action: {
    flex: 1,
    width: ACTION_W,
    alignItems: "center",
    justifyContent: "center",
  },
  actionText: { fontWeight: "700", fontSize: 14 },
});
