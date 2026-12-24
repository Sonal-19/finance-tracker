import { router } from "expo-router";
import { useState } from "react";
import { StyleSheet, Text } from "react-native";

import { SheetHeader } from "@/components/sheet-header";
import { SheetScrollView } from "@/components/sheet-scroll";
import {
  Card,
  Field,
  ListRow,
  RowCard,
  SectionLabel,
  ui,
} from "@/components/ui";
import { UserResults } from "@/components/user-search";
import { haptic } from "@/lib/haptics";
import { type FoundUser, usePeople, useTagPerson } from "@/lib/split";
import { useColors } from "@/lib/theme";

export default function NewChat() {
  const c = useColors();
  const [text, setText] = useState("");
  const people = usePeople().data;
  const tag = useTagPerson();
  const [opening, setOpening] = useState<number | null>(null);
  const linked = (people ?? []).filter((p) => p.linkedUserId);

  const open = (userId: number) => {
    router.back();
    setTimeout(() => router.push(`/chat/u${userId}`), 350);
  };
  const pick = (u: FoundUser) => {
    if (tag.isPending) return;
    haptic("select");
    if (linked.some((p) => p.linkedUserId === u.id)) return open(u.id);
    setOpening(u.id);
    tag.mutate(
      { username: u.username },
      {
        onSuccess: () => open(u.id),
        onSettled: () => setOpening(null),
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
      <SheetHeader title="New chat" />
      <Card>
        <Field
          label="FIND SOMEONE"
          value={text}
          onChangeText={setText}
          placeholder="@username, name or email"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="off"
          autoFocus
          returnKeyType="search"
        />
      </Card>
      <UserResults
        text={text}
        busyId={opening}
        note={(u) =>
          linked.some((p) => p.linkedUserId === u.id) ? null : "Add & chat"
        }
        onPick={pick}
      />
      {!text.trim() && linked.length ? (
        <>
          <SectionLabel>YOUR PEOPLE ON SPENTOWL</SectionLabel>
          <RowCard>
            {linked.map((p, i) => (
              <ListRow
                key={p.id}
                first={i === 0}
                lead={{
                  person: p.name,
                  linked: true,
                  size: 38,
                  face: p.avatar,
                  userId: p.linkedUserId,
                }}
                title={p.name}
                subtitle={p.username ? `@${p.username}` : null}
                href
                onPress={() => {
                  haptic("select");
                  open(p.linkedUserId!);
                }}
              />
            ))}
          </RowCard>
        </>
      ) : null}
      {!text.trim() ? (
        <Text style={[styles.hint, { color: c.muted }]}>
          Someone new is added to your people, so you can split bills and chat.
        </Text>
      ) : null}
    </SheetScrollView>
  );
}

const styles = StyleSheet.create({
  hint: { fontSize: 13, marginHorizontal: 4 },
});
