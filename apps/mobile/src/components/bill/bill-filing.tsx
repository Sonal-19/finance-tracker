import { Text, View } from "react-native";

import { DateField } from "@/components/native/date-field";
import { Card, MenuRow } from "@/components/ui";
import { fromYmd, toYmd } from "@/lib/ymd";

import { styles } from "./bill-filing.styles";
import type { BillState } from "./use-bill";

export function BillFiling({
  groups,
  editId,
  groupId,
  setFilled,
  setGroupId,
  c,
  categoryId,
  cats,
  setCategoryId,
  newCategory,
  date,
  setDate,
}: Pick<
  BillState,
  | "groups"
  | "editId"
  | "groupId"
  | "setFilled"
  | "setGroupId"
  | "c"
  | "categoryId"
  | "cats"
  | "setCategoryId"
  | "newCategory"
  | "date"
  | "setDate"
>) {
  return (
    <Card>
      {groups.length && !editId ? (
        <>
          <MenuRow
            label="Group"
            value={String(groupId ?? "")}
            options={[
              { value: "", label: "None" },
              ...groups.map((g) => ({ value: String(g.id), label: g.name })),
            ]}
            onChange={(v) => {
              setFilled(false);
              setGroupId(Number(v) || null);
            }}
          />
          <View style={[styles.line, { backgroundColor: c.border }]} />
        </>
      ) : null}
      <MenuRow
        label="Category"
        value={String(categoryId ?? "")}
        options={[
          { value: "", label: "Auto" },
          ...cats.map((x) => ({ value: String(x.id), label: x.name })),
        ]}
        onChange={(v) => setCategoryId(Number(v) || null)}
        create={{
          label: "New category",
          onPress: () => newCategory({ type: "debit" }),
        }}
      />
      <View style={[styles.line, { backgroundColor: c.border }]} />
      <View style={styles.dateRow}>
        <Text style={{ color: c.foreground, fontSize: 16 }}>Date</Text>
        <DateField
          value={fromYmd(date)}
          max={new Date()}
          onChange={(d) => setDate(toYmd(d))}
        />
      </View>
    </Card>
  );
}
