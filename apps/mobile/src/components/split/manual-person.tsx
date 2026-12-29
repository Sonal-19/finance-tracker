import { Pressable, StyleSheet, Text, View } from "react-native";

import { SplitModeField } from "@/components/split/split-mode";
import { Card, Field, SectionLabel } from "@/components/ui";
import { haptic } from "@/lib/haptics";
import { rippleClip } from "@/lib/press";
import { RELATIONS } from "@/lib/split";

import type { NewPersonState } from "./use-new-person";

export function ManualPerson({
  nameRef,
  tried,
  nameError,
  name,
  setName,
  id,
  c,
  phone,
  setPhone,
  relation,
  ripple,
  setRelation,
  existing,
  splitMode,
  setSplitMode,
}: Pick<
  NewPersonState,
  | "nameRef"
  | "tried"
  | "nameError"
  | "name"
  | "setName"
  | "id"
  | "c"
  | "phone"
  | "setPhone"
  | "relation"
  | "ripple"
  | "setRelation"
  | "existing"
  | "splitMode"
  | "setSplitMode"
>) {
  return (
    <>
      <Card>
        <Field
          ref={nameRef}
          label="NAME"
          error={tried ? nameError : null}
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
      {existing?.linkedUserId ? (
        <SplitModeField
          name={existing.name.split(" ")[0]}
          mode={splitMode}
          onChange={setSplitMode}
        />
      ) : null}
    </>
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
