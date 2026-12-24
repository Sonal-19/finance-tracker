import {
  Button,
  Host,
  List,
  RNHostView,
  SwipeActions,
} from "@expo/ui/swift-ui";
import {
  listRowBackground,
  listRowInsets,
  listRowSeparator,
  listStyle,
  scrollContentBackground,
  scrollDisabled,
  tint,
} from "@expo/ui/swift-ui/modifiers";
import { type ReactNode, useState } from "react";
import { View } from "react-native";

import { IN_SCROLL } from "@/components/native/in-scroll";
import {
  LIST_ROW_H,
  TxnLink,
  useTxnActions,
} from "@/components/transaction-row";
import { haptic } from "@/lib/haptics";
import { usePrefs } from "@/lib/prefs";
import type { Txn } from "@/lib/queries";
import { useColors } from "@/lib/theme";

/** One rounded group of rows (a day on Transactions), with its heading. */
export type TxnGroup = { key: string; header?: ReactNode; txns: Txn[] };

/** Height every group heading must have (the list is sized from it).
 * SwiftUI's plain list draws a row no shorter than this, whatever its
 * content (measured on iOS 27), so a shorter heading made the list taller
 * than we sized it and cut off the last group. */
export const TXN_HEADER_H = 56;

/**
 * Transactions as a real iOS list (SwiftUI `List`), like Notes: the
 * system's own swipe actions (iOS 26: circles with a label under them),
 * one row open at a time across the whole list (opening another, scrolling
 * or a tap closes it), a full swipe left deletes. Each cell hosts our row
 * (`TxnLink` with the Notes-style `ListBody`, `LIST_ROW_H` tall: the swipe
 * buttons are circles only from about that height; tap zooms into the
 * transaction, touch and hold previews). Every group is a rounded card
 * (first and last rows round their corners), so a swiped row slides over
 * the page background and the buttons sit beside it, as in Notes.
 *
 * Swipe right: Edit. Swipe left: Delete · Copy · Share (a split's own share
 * has Open bill instead of Delete). Delete has no `role="destructive"`:
 * with that role SwiftUI slides the row out as soon as it's tapped (or
 * fully swiped), before the "Delete this transaction?" question, and
 * answering Cancel left it gone; the red tint alone keeps the look and the
 * row springs back until the delete really happens.
 * Android: `txn-list.android.tsx`.
 *
 * The list doesn't scroll itself: it sits in the screen's scroll view at
 * the height of its rows, so the large title, pull to refresh and paging
 * stay with that scroll view.
 */
export function TxnList({
  groups,
  inset = 16,
}: {
  groups: TxnGroup[];
  /** Space either side of the cards (0 where the screen already pads). */
  inset?: number;
}) {
  const swipe = usePrefs((s) => s.swipe);
  // Hosted rows don't take the cell's width by themselves: they'd size to
  // their text. Each gets the list's own width.
  const [width, setWidth] = useState(0);
  const height = groups.reduce(
    (h, g) => h + (g.header ? TXN_HEADER_H : 0) + g.txns.length * LIST_ROW_H,
    0,
  );
  return (
    <View
      style={{ height }}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
    >
      <Host {...IN_SCROLL} style={{ flex: 1 }}>
        <List
          modifiers={[
            listStyle("plain"),
            scrollDisabled(),
            scrollContentBackground("hidden"),
          ]}
        >
          {groups.flatMap((g) => [
            g.header ? (
              <Cell key={`h-${g.key}`} width={width}>
                {g.header}
              </Cell>
            ) : null,
            ...g.txns.map((t, i) => (
              <Row
                key={t.id}
                txn={t}
                first={i === 0}
                last={i === g.txns.length - 1}
                swipe={swipe}
                width={width}
                inset={inset}
              />
            )),
          ])}
        </List>
      </Host>
    </View>
  );
}

const ROW = [
  listRowInsets({ top: 0, bottom: 0, leading: 0, trailing: 0 }),
  listRowSeparator("hidden"),
  listRowBackground("#00000000"),
];

/** A row that doesn't swipe (a group heading). */
function Cell(p: { width: number; children: ReactNode }) {
  return (
    <SwipeActions modifiers={ROW}>
      <RNHostView matchContents={{ vertical: true }}>
        <View style={{ width: p.width, height: TXN_HEADER_H }}>
          {p.children}
        </View>
      </RNHostView>
    </SwipeActions>
  );
}

function Row(p: {
  txn: Txn;
  first: boolean;
  last: boolean;
  swipe: boolean;
  width: number;
  inset: number;
}) {
  const c = useColors();
  const a = useTxnActions(p.txn);
  const run = (fn: () => void) => () => {
    haptic("tap");
    fn();
  };
  const split = !!p.txn.splitId;
  return (
    <SwipeActions modifiers={ROW}>
      <RNHostView matchContents={{ vertical: true }}>
        <View style={{ width: p.width, paddingHorizontal: p.inset }}>
          <TxnLink txn={p.txn} list={{ first: p.first, last: p.last }} />
        </View>
      </RNHostView>
      {p.swipe ? (
        <SwipeActions.Actions edge="leading" allowsFullSwipe={false}>
          <Button
            label={split ? "Open bill" : "Edit"}
            systemImage={split ? "person.2" : "pencil"}
            modifiers={[tint(c.warning)]}
            onPress={run(a.edit)}
          />
        </SwipeActions.Actions>
      ) : null}
      {p.swipe ? (
        <SwipeActions.Actions edge="trailing" allowsFullSwipe={!split}>
          {split ? null : (
            <Button
              label="Delete"
              systemImage="trash"
              modifiers={[tint(c.destructive)]}
              onPress={run(a.remove)}
            />
          )}
          <Button
            label="Copy"
            systemImage="plus.square.on.square"
            modifiers={[tint(c.muted)]}
            onPress={run(a.duplicate)}
          />
          <Button
            label="Share"
            systemImage="square.and.arrow.up"
            modifiers={[tint(c.primary)]}
            onPress={run(a.share)}
          />
        </SwipeActions.Actions>
      ) : null}
    </SwipeActions>
  );
}
