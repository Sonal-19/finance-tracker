import { Stack } from "expo-router";
import { View } from "react-native";

import { styles } from "@/components/claim-list.styles";
import { NativeButton } from "@/components/native/button";
import type { RowAction } from "@/components/native/rows";
import { TxnList } from "@/components/txns/txn-list";
import { Empty, SectionLabel } from "@/components/ui";
import { viewAll } from "@/lib/book-scope";
import { haptic } from "@/lib/haptics";
import { useTxnList } from "@/lib/queries";
import { useToolbarIcon } from "@/lib/toolbar-icons";

const SHOWN = 20;

export function EntityToolbar({ actions }: { actions: RowAction[] }) {
  const tb_pencil = useToolbarIcon("pencil");
  const tb_ellipsis = useToolbarIcon("ellipsis");
  const [edit, ...rest] = actions;
  return (
    <Stack.Toolbar placement="right">
      <Stack.Toolbar.Button
        icon={tb_pencil}
        hidden={!edit}
        accessibilityLabel="Edit"
        onPress={() => {
          haptic("tap");
          edit?.onPress();
        }}
      />
      <Stack.Toolbar.Menu
        icon={tb_ellipsis}
        hidden={!rest.length}
        accessibilityLabel="More"
      >
        {rest.map((a) => (
          <Stack.Toolbar.MenuAction
            key={a.title}
            icon={a.icon}
            destructive={a.destructive}
            onPress={a.onPress}
          >
            {a.title}
          </Stack.Toolbar.MenuAction>
        ))}
      </Stack.Toolbar.Menu>
    </Stack.Toolbar>
  );
}

export function EntityTxns(props: {
  only: { accountId: number } | { bookId: number };
  empty: string;
}) {
  const q = useTxnList(props.only);
  const txns = (q.data?.pages ?? [])
    .flatMap((p) => p?.items ?? [])
    .slice(0, SHOWN);
  return (
    <>
      <View style={styles.head}>
        <SectionLabel>TRANSACTIONS</SectionLabel>
        {txns.length ? (
          <NativeButton
            variant="plain"
            size="small"
            label="View all"
            onPress={() => viewAll(props.only)}
          />
        ) : null}
      </View>
      {txns.length ? (
        <TxnList groups={[{ key: "entity", txns }]} inset={0} />
      ) : (
        <Empty>
          {q.isPending ? "Loading…" : (q.error?.message ?? props.empty)}
        </Empty>
      )}
    </>
  );
}
