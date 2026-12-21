import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { Segmented } from "@/components/native/segmented";
import { SheetScrollView } from "@/components/sheet-scroll";
import { Card, Field, SectionLabel, SheetHeader, ui } from "@/components/ui";
import { haptic } from "@/lib/haptics";
import { handBack, idOf } from "@/lib/pick-return";
import { rippleClip, useRipple } from "@/lib/press";
import {
  type Relation,
  RELATIONS,
  usePeople,
  useSavePerson,
  useTagPerson,
} from "@/lib/split";
import { useColors } from "@/lib/theme";

/**
 * Add someone to split with: by @username (they're on SpentOwl and see the
 * bills too) or just by name. `?id=` edits a person.
 */
export default function NewPerson() {
  const c = useColors();
  const ripple = useRipple();
  const p = useLocalSearchParams<{ id?: string; pick?: string }>();
  const id = Number(p.id) || 0;
  const existing = usePeople().data?.find((p) => p.id === id);
  const save = useSavePerson();
  const tagPerson = useTagPerson();

  const [mode, setMode] = useState<"username" | "name">(
    id ? "name" : "username",
  );
  const [username, setUsername] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [relation, setRelation] = useState<Relation>("friend");
  const filled = useRef(false);

  useEffect(() => {
    if (!existing || filled.current) return;
    filled.current = true;
    setName(existing.name);
    setPhone(existing.phone ?? "");
    setRelation(existing.relation);
  }, [existing]);

  const saving = save.isPending || tagPerson.isPending;
  const canSave =
    mode === "username"
      ? /^@?[a-zA-Z0-9_]{3,20}$/.test(username.trim())
      : name.trim().length > 0;
  const done = {
    onSuccess: (row: unknown) => {
      if (!id) handBack(p.pick, idOf(row));
      router.back();
    },
  };
  const submit = () => {
    if (!canSave) return;
    if (mode === "username") tagPerson.mutate(username.trim(), done);
    else
      save.mutate(
        {
          id: id || undefined,
          name: name.trim(),
          phone: phone.trim() || null,
          relation,
        },
        done,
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
        title={id ? "Edit person" : "Add a person"}
        canSave={canSave}
        saving={saving}
        onSave={submit}
      />
      {!id ? (
        <Segmented
          style={{ width: "100%", height: 36 }}
          value={mode}
          options={
            [
              { value: "username", label: "On SpentOwl" },
              { value: "name", label: "By name" },
            ] as const
          }
          onChange={(v) => {
            setMode(v as "username" | "name");
          }}
        />
      ) : null}

      {mode === "username" ? (
        <>
          <Card>
            <Field
              label="THEIR USERNAME"
              value={username}
              onChangeText={setUsername}
              placeholder="@username"
              autoCapitalize="none"
              autoCorrect={false}
              autoFocus
              returnKeyType="done"
              onSubmitEditing={submit}
            />
          </Card>
          <Text style={{ color: c.muted, fontSize: 13, marginHorizontal: 4 }}>
            The exact username they picked (Settings on their app). They see the
            bills you add with them, can chat with you and record payments too.
          </Text>
        </>
      ) : (
        <>
          <Card>
            <Field
              label="NAME"
              value={name}
              onChangeText={setName}
              placeholder="Rahul, Mum…"
              maxLength={60}
              autoFocus={!id}
            />
            <View style={[styles.line, { backgroundColor: c.border }]} />
            <Field
              label="PHONE (FOR WHATSAPP REMINDERS)"
              value={phone}
              onChangeText={setPhone}
              placeholder="Optional"
              keyboardType="phone-pad"
              maxLength={20}
            />
          </Card>
          <SectionLabel>RELATION</SectionLabel>
          <View style={styles.chips}>
            {RELATIONS.map((r) => {
              const on = r.value === relation;
              return (
                <Pressable
                  android_ripple={ripple}
                  key={r.value}
                  onPress={() => {
                    haptic("select");
                    setRelation(r.value);
                  }}
                  style={[
                    rippleClip,
                    styles.chip,
                    {
                      backgroundColor: on ? c.primary : c.card,
                      borderColor: on ? "transparent" : c.border,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: on ? c.onPrimary : c.foreground,
                      fontSize: 15,
                    }}
                  >
                    {r.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </>
      )}
    </SheetScrollView>
  );
}

const styles = StyleSheet.create({
  line: { height: StyleSheet.hairlineWidth, marginLeft: 16 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
