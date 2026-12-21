import { router, useLocalSearchParams } from "expo-router";
import { type ComponentRef, useEffect, useRef, useState } from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  type TextInput,
  View,
} from "react-native";

import { Segmented } from "@/components/native/segmented";
import { SheetScrollView } from "@/components/sheet-scroll";
import { Card, Field, SectionLabel, SheetHeader, ui } from "@/components/ui";
import { UserResults } from "@/components/user-search";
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
 * Add someone to split with: someone on SpentOwl (search by username, name
 * or email and tap them, or type the exact @username and save; they see
 * the bills too) or just by name. `?id=` edits a person. Save stays
 * tappable: with something missing it marks the field and focuses it.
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
  const [tried, setTried] = useState(false);
  const [picking, setPicking] = useState<number | null>(null);
  const usernameRef = useRef<ComponentRef<typeof TextInput>>(null);
  const nameRef = useRef<ComponentRef<typeof TextInput>>(null);

  useEffect(() => {
    if (!existing || filled.current) return;
    filled.current = true;
    setName(existing.name);
    setPhone(existing.phone ?? "");
    setRelation(existing.relation);
  }, [existing]);

  const saving = save.isPending || tagPerson.isPending;
  const usernameOk = /^@?[a-zA-Z0-9_]{3,20}$/.test(username.trim());
  const missing =
    mode === "username"
      ? usernameOk
        ? null
        : username.trim()
          ? "Pick them from the list, or type their exact @username"
          : "Search for them, or type their @username"
      : name.trim()
        ? null
        : "Add their name";
  const people = usePeople().data;
  const done = {
    onSuccess: (row: unknown) => {
      if (!id) handBack(p.pick, idOf(row));
      router.back();
    },
  };
  const submit = () => {
    if (saving) return;
    if (missing) {
      haptic("warning");
      setTried(true);
      // After the ✓ press has settled, or the focus doesn't move.
      setTimeout(
        () => (mode === "username" ? usernameRef : nameRef).current?.focus(),
        80,
      );
      return;
    }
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
        canSave={!saving}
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
            setTried(false);
          }}
        />
      ) : null}

      {mode === "username" ? (
        <>
          <Card>
            <Field
              ref={usernameRef}
              label="FIND THEM"
              value={username}
              onChangeText={setUsername}
              placeholder="@username, name or email"
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="off"
              autoFocus
              returnKeyType="done"
              onSubmitEditing={submit}
              error={tried ? missing : null}
            />
          </Card>
          <UserResults
            text={username}
            busyId={picking}
            note={(u) =>
              people?.some((x) => x.linkedUserId === u.id) ? "Added" : null
            }
            onPick={(u) => {
              if (saving) return;
              haptic("select");
              setPicking(u.id);
              tagPerson.mutate(u.username, {
                ...done,
                onSettled: () => setPicking(null),
              });
            }}
          />
          <Text style={{ color: c.muted, fontSize: 13, marginHorizontal: 4 }}>
            They see the bills you add with them, can chat with you and record
            payments too.
          </Text>
        </>
      ) : (
        <>
          <Card>
            <Field
              ref={nameRef}
              label="NAME"
              error={tried ? missing : null}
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
