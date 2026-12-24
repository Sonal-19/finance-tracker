import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { ColorPicker, IconPicker } from "@/components/look-pickers";
import { NativeSwitch } from "@/components/native/switch";
import { SheetHeader } from "@/components/sheet-header";
import { SheetScrollView } from "@/components/sheet-scroll";
import { Card, EntityIcon, Field, SectionLabel, ui } from "@/components/ui";
import { haptic } from "@/lib/haptics";
import { BOOK_ICONS } from "@/lib/icons";
import { useBooks, useSaveBook } from "@/lib/manage";
import { handBack, idOf } from "@/lib/pick-return";
import { useSaveGuard } from "@/lib/save-guard";
import { useColors } from "@/lib/theme";

export default function EditBook() {
  const c = useColors();
  const p = useLocalSearchParams<{ id?: string; pick?: string }>();
  const id = Number(p.id) || 0;
  const existing = useBooks().data?.find((b) => b.id === id);
  const save = useSaveBook();

  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const [icon, setIcon] = useState("book-open");
  const [color, setColor] = useState("#0f766e");
  const [separate, setSeparate] = useState(false);
  const filled = useRef(false);

  useEffect(() => {
    if (!existing || filled.current) return;
    filled.current = true;
    setName(existing.name);
    setNote(existing.note ?? "");
    setIcon(existing.icon);
    setColor(existing.color);
    setSeparate(existing.totals === "separate");
  }, [existing]);

  const guard = useSaveGuard();
  const missing = !name.trim() ? guard.need("name", "Add a name") : null;
  const submit = () => {
    if (!guard.ok(missing)) return;
    save.mutate(
      {
        id: id || undefined,
        name: name.trim(),
        note: note.trim() || null,
        icon,
        color,
        totals: separate ? "separate" : "included",
      },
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
        title={id ? "Edit book" : "New book"}
        saving={save.isPending}
        onSave={submit}
      />
      <View style={{ alignItems: "center", paddingVertical: 4 }}>
        <EntityIcon icon={icon} color={color} size={64} />
      </View>
      <Card>
        <Field
          ref={guard.ref("name")}
          label="NAME"
          error={guard.error("name", missing)}
          value={name}
          onChangeText={setName}
          placeholder="Family, Office, Mum…"
          maxLength={40}
          autoFocus={!id}
        />
        <View style={[styles.line, { backgroundColor: c.border }]} />
        <Field
          label="NOTE"
          value={note}
          onChangeText={setNote}
          placeholder="Optional"
          maxLength={300}
        />
      </Card>
      <Card>
        <View style={styles.switchRow}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ color: c.foreground, fontSize: 16 }}>
              Keep separate
            </Text>
            <Text style={{ color: c.muted, fontSize: 13 }}>
              Paid on someone's behalf: left out of your own totals and shown as
              spent − received back = due.
            </Text>
          </View>
          <NativeSwitch
            value={separate}
            onChange={(v) => {
              haptic("select");
              setSeparate(v);
            }}
          />
        </View>
      </Card>
      <SectionLabel>ICON</SectionLabel>
      <IconPicker
        value={icon}
        color={color}
        icons={BOOK_ICONS}
        onChange={setIcon}
      />
      <SectionLabel>COLOUR</SectionLabel>
      <ColorPicker value={color} onChange={setColor} />
    </SheetScrollView>
  );
}

const styles = StyleSheet.create({
  line: { height: StyleSheet.hairlineWidth, marginLeft: 16 },
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
});
