import { Host, Picker, Text as SText } from "@expo/ui/swift-ui";
import { pickerStyle, tag } from "@expo/ui/swift-ui/modifiers";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { ScrollView, View } from "react-native";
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
import { haptic } from "@/lib/haptics";
import { useSaveCategory } from "@/lib/manage";
import { useCategories } from "@/lib/queries";
import { useColors } from "@/lib/theme";

/** Add or edit a category (the type can't change once it exists). */
export default function EditCategory() {
  const c = useColors();
  const p = useLocalSearchParams<{ id?: string; type?: string }>();
  const id = Number(p.id) || 0;
  const existing = useCategories().data?.find((x) => x.id === id);
  const save = useSaveCategory();

  const [name, setName] = useState("");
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

  const canSave = name.trim().length > 0;
  const submit = () => {
    if (!canSave) return;
    save.mutate(
      { id: id || undefined, name: name.trim(), type, icon, color },
      { onSuccess: () => router.back() },
    );
  };

  return (
    <ScrollView
      style={{ backgroundColor: c.background }}
      contentContainerStyle={ui.sheet}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
      contentInsetAdjustmentBehavior="automatic"
      keyboardDismissMode="interactive"
    >
      <SheetHeader
        title={id ? "Edit category" : "New category"}
        canSave={canSave}
        saving={save.isPending}
        onSave={submit}
      />
      <View style={{ alignItems: "center", paddingVertical: 4 }}>
        <EntityIcon icon={icon} color={color} size={64} />
      </View>
      {!id ? (
        <Host style={{ width: "100%", height: 36 }}>
          <Picker
            selection={type}
            onSelectionChange={(v) => {
              haptic("select");
              setType(v as "debit" | "credit");
            }}
            modifiers={[pickerStyle("segmented")]}
          >
            <SText modifiers={[tag("debit")]}>Expense</SText>
            <SText modifiers={[tag("credit")]}>Income</SText>
          </Picker>
        </Host>
      ) : null}
      <Card>
        <Field
          label="NAME"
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
    </ScrollView>
  );
}
