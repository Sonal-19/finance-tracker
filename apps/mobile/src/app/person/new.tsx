import { router, useLocalSearchParams } from "expo-router";
import { type ComponentRef, useEffect, useRef, useState } from "react";
import {
  Keyboard,
  Pressable,
  StyleSheet,
  Text,
  type TextInput,
  View,
} from "react-native";

import { NativeButton } from "@/components/native/button";
import { Segmented } from "@/components/native/segmented";
import { SheetScrollView } from "@/components/sheet-scroll";
import { SplitModeField } from "@/components/split/split-mode";
import {
  Card,
  Field,
  ListRow,
  RowCard,
  SectionLabel,
  SheetHeader,
  ui,
} from "@/components/ui";
import { UserResults } from "@/components/user-search";
import { haptic } from "@/lib/haptics";
import { handBack, idOf } from "@/lib/pick-return";
import { rippleClip, useRipple } from "@/lib/press";
import {
  type FoundUser,
  type Relation,
  RELATIONS,
  usePeople,
  useSavePerson,
  useTagPerson,
} from "@/lib/split";
import type { SplitMode } from "@/lib/split-answers";
import { useColors } from "@/lib/theme";

/**
 * Add someone to split with: someone on SpentOwl (search by username, name
 * or email and tap them, or type the exact @username; they see the bills
 * too) or just by name. `?id=` edits a person. For someone on SpentOwl both
 * also set how the bills they add are handled. Save stays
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
  /** Found and tapped: shown as chosen until saved (✕ goes back). */
  const [picked, setPicked] = useState<FoundUser | null>(null);
  const [splitMode, setSplitMode] = useState<SplitMode | null>(null);
  const usernameRef = useRef<ComponentRef<typeof TextInput>>(null);
  const nameRef = useRef<ComponentRef<typeof TextInput>>(null);

  useEffect(() => {
    if (!existing || filled.current) return;
    filled.current = true;
    setName(existing.name);
    setPhone(existing.phone ?? "");
    setRelation(existing.relation);
    setSplitMode(existing.splitMode);
  }, [existing]);

  const saving = save.isPending || tagPerson.isPending;
  const usernameOk = /^@?[a-zA-Z0-9_]{3,20}$/.test(username.trim());
  const missing =
    mode === "username"
      ? picked || usernameOk
        ? null
        : username.trim()
          ? "Pick them from the list, or type their exact @username"
          : "Search for them, or type their @username"
      : name.trim()
        ? null
        : "Add their name";
  const people = usePeople().data;
  const added = people?.some((x) => x.linkedUserId === picked?.id);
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
    if (mode === "username")
      tagPerson.mutate(
        {
          username: picked?.username ?? username.trim(),
          splitMode: splitMode ?? undefined,
        },
        done,
      );
    else
      save.mutate(
        {
          id: id || undefined,
          name: name.trim(),
          phone: phone.trim() || null,
          relation,
          splitMode:
            existing?.linkedUserId && splitMode ? splitMode : undefined,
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
          {picked ? (
            <RowCard>
              <ListRow
                first
                lead={{
                  person: picked.name,
                  linked: true,
                  size: 38,
                  face: picked.avatar,
                  userId: picked.id,
                }}
                title={picked.name}
                subtitle={`@${picked.username}`}
                value={{ text: "Change", quiet: true }}
                onPress={() => setPicked(null)}
              />
            </RowCard>
          ) : (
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
          )}
          {picked ? null : (
            <UserResults
              text={username}
              note={(u) =>
                people?.some((x) => x.linkedUserId === u.id) ? "Added" : null
              }
              onPick={(u) => {
                if (saving) return;
                haptic("select");
                Keyboard.dismiss();
                setPicked(u);
                // Already added: start from what's set for them.
                const known = people?.find((x) => x.linkedUserId === u.id);
                if (known?.splitMode) setSplitMode(known.splitMode);
              }}
            />
          )}
          {picked || (usernameOk && username.trim().startsWith("@")) ? (
            <SplitModeField
              name={picked?.name.split(" ")[0]}
              mode={splitMode}
              onChange={setSplitMode}
            />
          ) : null}
          {picked ? (
            <NativeButton
              wide
              label={added ? "Save" : `Add ${picked.name.split(" ")[0]}`}
              busy={saving}
              onPress={submit}
            />
          ) : null}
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
          {existing?.linkedUserId ? (
            <SplitModeField
              name={existing.name.split(" ")[0]}
              mode={splitMode}
              onChange={setSplitMode}
            />
          ) : null}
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
