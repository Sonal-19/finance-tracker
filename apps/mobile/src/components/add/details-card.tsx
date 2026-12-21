import { StyleSheet, Text, View } from "react-native";

import { DateField } from "@/components/native/date-field";
import { NativeSwitch } from "@/components/native/switch";
import { MenuRow } from "@/components/ui";
import { haptic } from "@/lib/haptics";
import { useBooks } from "@/lib/manage";
import { useCreateAndPick } from "@/lib/pick-return";
import { useAccounts } from "@/lib/queries";
import { useColors } from "@/lib/theme";
import { fromYmd, toYmd } from "@/lib/ymd";

/**
 * The add sheet's details card: payment method, book, the running event's
 * tag and the date. "New payment method" / "New book" in the menus open
 * that form and pick what was made (`lib/pick-return.ts`).
 */
export function DetailsCard(props: {
  type: "debit" | "credit";
  accountId: number | null;
  onAccount: (id: number) => void;
  bookId: number | null;
  onBook: (id: number) => void;
  /** The event shown (running, or the one an edited entry is tagged to). */
  event: { id: number; name: string } | null;
  eventOn: boolean;
  onEvent: (id: number | null) => void;
  date: string;
  onDate: (ymd: string) => void;
}) {
  const c = useColors();
  const accounts = useAccounts();
  const books = useBooks();
  const newAccount = useCreateAndPick("account", props.onAccount);
  const newBook = useCreateAndPick("book", props.onBook);

  const active = (accounts.data?.accounts ?? []).filter(
    (a) => a.status === "active",
  );
  // Default first (the API orders books that way).
  const activeBooks = (books.data ?? []).filter((b) => b.status === "active");
  const defaultAccount = active.find((a) => a.defaultSince) ?? active[0];
  const defaultBook = activeBooks.find((b) => b.defaultSince) ?? activeBooks[0];
  const line = <View style={[styles.line, { backgroundColor: c.border }]} />;

  return (
    <View style={[styles.card, { backgroundColor: c.card }]}>
      {active.length > 0 ? (
        <>
          <MenuRow
            label={props.type === "credit" ? "Received in" : "Paid with"}
            value={String(props.accountId ?? defaultAccount?.id ?? "")}
            options={active.map((a) => ({
              value: String(a.id),
              label: a.name,
            }))}
            onChange={(v) => props.onAccount(Number(v))}
            create={{
              label: "New payment method",
              onPress: () => newAccount(),
            }}
          />
          {line}
        </>
      ) : null}
      {activeBooks.length > 1 ? (
        <>
          <MenuRow
            label="Book"
            value={String(props.bookId ?? defaultBook?.id ?? "")}
            options={activeBooks.map((b) => ({
              value: String(b.id),
              label: b.name,
            }))}
            onChange={(v) => props.onBook(Number(v))}
            create={{ label: "New book", onPress: () => newBook() }}
          />
          {line}
        </>
      ) : null}
      {props.event ? (
        <>
          <View style={styles.row}>
            <Text
              style={[styles.label, { color: c.foreground, flex: 1 }]}
              numberOfLines={1}
            >
              {props.event.name}
            </Text>
            <NativeSwitch
              value={props.eventOn}
              onChange={(v) => {
                haptic("select");
                props.onEvent(v && props.event ? props.event.id : null);
              }}
              accessibilityLabel={`Tag to ${props.event.name}`}
            />
          </View>
          {line}
        </>
      ) : null}
      <View style={styles.row}>
        <Text style={[styles.label, { color: c.foreground }]}>Date</Text>
        <DateField
          value={fromYmd(props.date)}
          max={new Date()}
          onChange={(d) => props.onDate(toYmd(d))}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 14, overflow: "hidden" },
  row: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    minHeight: 50,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  line: { height: StyleSheet.hairlineWidth, marginLeft: 16 },
  label: { fontSize: 16 },
});
