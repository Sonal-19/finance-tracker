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

export type TxnGroup = { key: string; header?: ReactNode; txns: Txn[] };

// SwiftUI's plain list draws no row shorter than this; a shorter heading makes the list taller than measured.
export const TXN_HEADER_H = 56;

export function TxnList({
  groups,
  inset = 16,
}: {
  groups: TxnGroup[];
  inset?: number;
}) {
  const swipe = usePrefs((s) => s.swipe);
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
