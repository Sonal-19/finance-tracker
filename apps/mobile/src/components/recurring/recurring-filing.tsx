import { View } from "react-native";

import { TextRow } from "@/components/form-rows";
import { Card, MenuRow } from "@/components/ui";

import { styles } from "./styles";
import type { RecurringEditState } from "./use-recurring-edit";

export function RecurringFiling({
  active,
  type,
  accountId,
  defaultAccount,
  setAccountId,
  newAccount,
  activeBooks,
  c,
  bookId,
  defaultBook,
  setBookId,
  newBook,
  note,
  setNote,
  copy,
}: Pick<
  RecurringEditState,
  | "active"
  | "type"
  | "accountId"
  | "defaultAccount"
  | "setAccountId"
  | "newAccount"
  | "activeBooks"
  | "c"
  | "bookId"
  | "defaultBook"
  | "setBookId"
  | "newBook"
  | "note"
  | "setNote"
  | "copy"
>) {
  return (
    <Card>
      {active.length > 1 ? (
        <MenuRow
          label={type === "credit" ? "Received in" : "Paid with"}
          value={String(accountId ?? defaultAccount?.id ?? "")}
          options={active.map((a) => ({
            value: String(a.id),
            label: a.name,
          }))}
          onChange={(v) => setAccountId(Number(v))}
          create={{
            label: "New payment method",
            onPress: () => newAccount(),
          }}
        />
      ) : null}
      {activeBooks.length > 1 ? (
        <View style={[styles.sep, { borderTopColor: c.border }]}>
          <MenuRow
            label="Book"
            value={String(bookId ?? defaultBook?.id ?? "")}
            options={activeBooks.map((b) => ({
              value: String(b.id),
              label: b.name,
            }))}
            onChange={(v) => setBookId(Number(v))}
            create={{ label: "New book", onPress: () => newBook() }}
          />
        </View>
      ) : null}
      <TextRow
        first={active.length <= 1 && activeBooks.length <= 1}
        label="Label"
        value={note}
        onChangeText={setNote}
        placeholder="Rent, Netflix…"
        maxLength={500}
        editable={!copy}
      />
    </Card>
  );
}
