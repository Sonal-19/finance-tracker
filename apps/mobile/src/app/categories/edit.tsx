import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { View } from "react-native";

import { Segmented } from "@/components/native/segmented";
import { SheetScrollView } from "@/components/sheet-scroll";
import {
  Card,
  ColorPicker,
  EntityIcon,
  Field,
  IconPicker,
  SectionLabel,
  SheetHeader,
  ui,
} from "@/components/ui";
import { useSaveCategory } from "@/lib/manage";
import { handBack, idOf } from "@/lib/pick-return";
import { useCategories } from "@/lib/queries";
import { useSaveGuard } from "@/lib/save-guard";
import { useColors } from "@/lib/theme";

/** Add or edit a category (the type can't change once it exists). */
export default function EditCategory() {
  const c = useColors();
  const p = useLocalSearchParams<{
    id?: string;
    type?: string;
    /** Prefilled name (e.g. what was searched for in the picker). */
    name?: string;
    /** Hand the new id back to the picker that opened this. */
    pick?: string;
  }>();
  const id = Number(p.id) || 0;
  const existing = useCategories().data?.find((x) => x.id === id);
  const save = useSaveCategory();

  const [name, setName] = useState(p.name ?? "");
  const [type, setType] = useState<"debit" | "credit">(
    p.type === "credit" ? "credit" : "debit",
  );
  const [icon, setIcon] = useState("shopping-bag");
  const [color, setColor] = useState("#ea580c");
  const filled = useRef(false);

  useEffect(() => {
    if (!existing || filled.current) return;
    filled.current = true;
    setName(existing.name);
    setType(existing.type);
    setIcon(existing.icon);
    setColor(existing.color);
  }, [existing]);

  const guard = useSaveGuard();
  const missing = !name.trim() ? guard.need("name", "Add a name") : null;
  const submit = () => {
    if (!guard.ok(missing)) return;
    save.mutate(
      { id: id || undefined, name: name.trim(), type, icon, color },
      {
        onSuccess: (row) => {
          if (!id) handBack(p.pick, idOf(row));
          router.back();
        },
      },
    );
  };

  return (
    <SheetScrollView
      style={{ backgroundColor: c.background }}
      contentContainerStyle={ui.sheet}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
      contentInsetAdjustmentBehavior="automatic"
      keyboardDismissMode="interactive"
    >
      <SheetHeader
        title={id ? "Edit category" : "New category"}
        saving={save.isPending}
        onSave={submit}
      />
      <View style={{ alignItems: "center", paddingVertical: 4 }}>
        <EntityIcon icon={icon} color={color} size={64} />
      </View>
      {!id ? (
        <Segmented
          style={{ width: "100%", height: 36 }}
          value={type}
          options={
            [
              { value: "debit", label: "Expense" },
              { value: "credit", label: "Income" },
            ] as const
          }
          onChange={(v) => {
            setType(v as "debit" | "credit");
          }}
        />
      ) : null}
      <Card>
        <Field
          ref={guard.ref("name")}
          label="NAME"
          error={guard.error("name", missing)}
          value={name}
          onChangeText={setName}
          placeholder="Groceries, Salary…"
          maxLength={40}
          autoFocus={!id}
        />
      </Card>
      <SectionLabel>ICON</SectionLabel>
      <IconPicker value={icon} color={color} onChange={setIcon} />
      <SectionLabel>COLOUR</SectionLabel>
      <ColorPicker value={color} onChange={setColor} />
    </SheetScrollView>
  );
}
