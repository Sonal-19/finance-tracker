import { router } from "expo-router";
import { useState } from "react";
import { StyleSheet, Text } from "react-native";

import { SheetScrollView } from "@/components/sheet-scroll";
import {
  Avatar,
  Card,
  Field,
  ListRow,
  SectionLabel,
  SheetHeader,
  ui,
} from "@/components/ui";
import { UserResults } from "@/components/user-search";
import { haptic } from "@/lib/haptics";
import { type FoundUser, usePeople, useTagPerson } from "@/lib/split";
import { useColors } from "@/lib/theme";

/**
 * New chat (Chats' top right): search SpentOwl users by username, name or
 * email, the same list as Add a person, and open a chat with one. Two
 * users can chat once either has tagged the other, so someone not in the
 * user's people yet is tagged (added to their people) first. Empty, it
 * lists the people already on SpentOwl.
 */
export default function NewChat() {
  const c = useColors();
  const [text, setText] = useState("");
  const people = usePeople().data;
  const tag = useTagPerson();
  const [opening, setOpening] = useState<number | null>(null);
  const linked = (people ?? []).filter((p) => p.linkedUserId);

  const open = (userId: number) => {
    router.back();
    // After the sheet has gone, or the push lands under it.
    setTimeout(() => router.push(`/chat/u${userId}`), 350);
  };
  const pick = (u: FoundUser) => {
    if (tag.isPending) return;
    haptic("select");
    if (linked.some((p) => p.linkedUserId === u.id)) return open(u.id);
    setOpening(u.id);
    tag.mutate(u.username, {
      onSuccess: () => open(u.id),
      onSettled: () => setOpening(null),
    });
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
          <Card>
            {linked.map((p, i) => (
              <ListRow
                key={p.id}
                first={i === 0}
                left={
                  <Avatar
                    name={p.name}
                    linked
                    size={38}
                    face={p.avatar}
                    userId={p.linkedUserId}
                  />
                }
                title={p.name}
                subtitle={p.username ? `@${p.username}` : null}
                href
                onPress={() => {
                  haptic("select");
                  open(p.linkedUserId!);
                }}
              />
            ))}
          </Card>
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
