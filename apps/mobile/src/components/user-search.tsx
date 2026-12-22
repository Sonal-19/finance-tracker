import { ActivityIndicator, StyleSheet, Text, View } from "react-native";

import { ListRow, RowCard } from "@/components/ui";
import { IOS } from "@/lib/platform";
import { type FoundUser, USER_SEARCH_MIN, useUserSearch } from "@/lib/split";
import { useColors } from "@/lib/theme";

/**
 * Other SpentOwl users matching `text` (username, name or exact email),
 * each with their avatar; a tap picks one. `note` labels a row (e.g.
 * "Added" for someone already in the user's people).
 */
export function UserResults(props: {
  text: string;
  onPick: (u: FoundUser) => void;
  note?: (u: FoundUser) => string | null;
  busyId?: number | null;
}) {
  const c = useColors();
  const s = useUserSearch(props.text);
  const typed = props.text.trim().length > 0;
  const hint = !typed
    ? null
    : s.tooShort
      ? `Type at least ${USER_SEARCH_MIN} letters of their username, name or email.`
      : s.settled && !s.results.length
        ? (s.error?.message ??
          "No one found. Check the spelling, or try their email.")
        : null;
  return (
    <>
      {s.results.length ? (
        <RowCard>
          {s.results.map((u, i) => {
            const note = props.note?.(u);
            const busy = props.busyId === u.id;
            return (
              <ListRow
                key={u.id}
                first={i === 0}
                lead={{
                  person: u.name,
                  linked: true,
                  size: 38,
                  face: u.avatar,
                  userId: u.id,
                }}
                title={u.name}
                subtitle={`@${u.username}`}
                right={
                  busy && IOS ? <ActivityIndicator color={c.muted} /> : null
                }
                value={
                  busy
                    ? IOS
                      ? null
                      : { text: "Opening…", quiet: true }
                    : note
                      ? { text: note, quiet: true }
                      : null
                }
                href
                onPress={() => props.onPick(u)}
              />
            );
          })}
        </RowCard>
      ) : null}
      {s.searching && !s.results.length ? (
        <View style={styles.wait}>
          <ActivityIndicator color={c.muted} />
        </View>
      ) : null}
      {hint ? (
        <Text style={[styles.hint, { color: c.muted }]}>{hint}</Text>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  wait: { paddingVertical: 12 },
  hint: { fontSize: 13, marginHorizontal: 4 },
});
