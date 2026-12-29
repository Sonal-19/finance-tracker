import { Keyboard, Text } from "react-native";

import { NativeButton } from "@/components/native/button";
import { SplitModeField } from "@/components/split/split-mode";
import { Card, Field, ListRow, RowCard } from "@/components/ui";
import { UserResults } from "@/components/user-search";
import { haptic } from "@/lib/haptics";

import type { NewPersonState } from "./use-new-person";

export function FindPerson({
  id,
  existing,
  picked,
  setPicked,
  usernameRef,
  username,
  setUsername,
  submit,
  tried,
  usernameError,
  people,
  saving,
  setSplitMode,
  usernameOk,
  splitMode,
  added,
  c,
}: Pick<
  NewPersonState,
  | "id"
  | "existing"
  | "picked"
  | "setPicked"
  | "usernameRef"
  | "username"
  | "setUsername"
  | "submit"
  | "tried"
  | "usernameError"
  | "people"
  | "saving"
  | "setSplitMode"
  | "usernameOk"
  | "splitMode"
  | "added"
  | "c"
>) {
  return (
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
            autoFocus={!id}
            returnKeyType="done"
            onSubmitEditing={submit}
            error={tried ? usernameError : null}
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
      {picked && !id ? (
        <NativeButton
          wide
          label={added ? "Save" : `Add ${picked.name.split(" ")[0]}`}
          busy={saving}
          onPress={submit}
        />
      ) : null}
      <Text style={{ color: c.muted, fontSize: 13, marginHorizontal: 4 }}>
        {existing
          ? `Tag ${existing.name.split(" ")[0]} if they're on SpentOwl. They'll see the bills you've already added with them and new ones, and can chat with you and record payments too.`
          : "They see the bills you add with them, can chat with you and record payments too."}
      </Text>
    </>
  );
}
