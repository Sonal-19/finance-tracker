import { AVATAR_EMOJIS, isAvatarBg, lastEmoji } from "$/lib/utils/avatar";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import { FaceView } from "@/components/avatar";
import { NativeButton } from "@/components/native/button";
import { SheetScrollView } from "@/components/sheet-scroll";
import { Card, SectionLabel, SheetHeader, ui } from "@/components/ui";
import { attachFrom } from "@/lib/attachments";
import {
  type AvatarDraft,
  type AvatarLook,
  initialsOf,
  useAvatar,
} from "@/lib/avatar";
import { haptic } from "@/lib/haptics";
import { COLORS } from "@/lib/icons";
import { canCrop, cropLocalPhoto } from "@/lib/photo-crop";
import { pressedStyle } from "@/lib/press";
import { forgetReceiptImage } from "@/lib/receipt";
import { useColors } from "@/lib/theme";

/**
 * Picks the avatar beside the user's name (Home, Settings, and what the
 * people they split and chat with see): a photo from the library, cropped
 * 1:1 (move and scale the square), an emoji (the grid or any typed one) on
 * a colour (the app's theme colour until another is picked), or their
 * initials. Choices only change the preview; ✓ saves them (Cancel drops
 * them).
 */
export default function AvatarScreen() {
  const c = useColors();
  const avatar = useAvatar();
  const [typed, setTyped] = useState("");
  const theme = isAvatarBg(c.primary) ? c.primary : COLORS[0]!;
  const colors = [theme, ...COLORS.filter((x) => x !== theme)];
  // What's saved now, as a draft; the disc colour is the saved one, else
  // the theme's.
  const [initial] = useState<AvatarDraft>(() => ({
    kind: avatar.look.kind,
    emoji: avatar.emoji,
    bg: avatar.bg || theme,
    newPhoto: null,
    dropPhoto: false,
  }));
  const [draft, setDraft] = useState(initial);
  const edit = (patch: Partial<AvatarDraft>) => {
    haptic("select");
    setDraft((d) => ({ ...d, ...patch }));
  };
  const current = draft.kind === "emoji" ? draft.emoji : null;
  const hasPhoto = !!draft.newPhoto || (!draft.dropPhoto && avatar.hasPhoto);
  const photo = draft.newPhoto
    ? { uri: draft.newPhoto }
    : draft.dropPhoto
      ? null
      : avatar.photoSource;
  const look: AvatarLook =
    draft.kind === "photo" && photo
      ? { kind: "photo", source: photo }
      : draft.kind === "emoji" && draft.emoji
        ? { kind: "emoji", emoji: draft.emoji, bg: draft.bg }
        : { kind: "initials", initials: initialsOf(avatar.name) };
  const dirty =
    draft.kind !== initial.kind ||
    !!draft.newPhoto ||
    draft.dropPhoto ||
    (draft.kind === "emoji" &&
      (draft.emoji !== initial.emoji || draft.bg !== initial.bg));

  const pickPhoto = async () => {
    const uri = await attachFrom("photos", { upright: false });
    if (!uri) return;
    const cropped = canCrop ? await cropLocalPhoto(uri, { square: true }) : uri;
    if (canCrop) forgetReceiptImage(uri);
    if (cropped) edit({ kind: "photo", newPhoto: cropped, dropPhoto: false });
  };
  const pickEmoji = (e: string) => edit({ kind: "emoji", emoji: e });
  const pickBg = (bg: string) =>
    edit(draft.emoji ? { bg, kind: "emoji" } : { bg });
  const removePhoto = () =>
    edit({
      newPhoto: null,
      dropPhoto: avatar.hasPhoto,
      kind:
        draft.kind !== "photo"
          ? draft.kind
          : draft.emoji
            ? "emoji"
            : "initials",
    });
  const save = async () => {
    if (await avatar.save(draft)) router.back();
  };

  return (
    <SheetScrollView
      style={{ backgroundColor: c.background }}
      contentContainerStyle={ui.sheet}
      keyboardShouldPersistTaps="handled"
      contentInsetAdjustmentBehavior="automatic"
    >
      <SheetHeader
        title="Your avatar"
        canSave={dirty}
        saving={avatar.saving}
        onSave={() => void save()}
      />
      <View style={styles.preview}>
        <FaceView look={look} size={104} />
        <Text style={[styles.name, { color: c.foreground }]}>
          {avatar.name || "You"}
        </Text>
      </View>
      <View style={styles.buttons}>
        <NativeButton
          label={hasPhoto ? "New photo" : "Choose photo"}
          symbol="photo.on.rectangle"
          size="regular"
          onPress={() => void pickPhoto()}
        />
        {hasPhoto && draft.kind !== "photo" ? (
          <NativeButton
            label="Use my photo"
            variant="glass"
            size="regular"
            onPress={() => edit({ kind: "photo" })}
          />
        ) : null}
      </View>

      <SectionLabel>EMOJI</SectionLabel>
      <Card>
        <View style={styles.grid}>
          {AVATAR_EMOJIS.map((e) => (
            <Pressable
              key={e}
              accessibilityRole="button"
              accessibilityLabel={`Use ${e}`}
              accessibilityState={{ selected: current === e }}
              onPress={() => pickEmoji(e)}
              style={({ pressed }) => [
                styles.cell,
                current === e && { backgroundColor: draft.bg },
                pressedStyle(pressed),
              ]}
            >
              <Text style={styles.emoji}>{e}</Text>
            </Pressable>
          ))}
        </View>
        <TextInput
          value={typed}
          onChangeText={(t) => {
            const e = lastEmoji(t);
            setTyped(e ?? "");
            if (e) pickEmoji(e);
          }}
          placeholder="Or type any emoji"
          placeholderTextColor={c.muted}
          style={[
            styles.input,
            { color: c.foreground, borderTopColor: c.border },
          ]}
          accessibilityLabel="Type an emoji"
        />
      </Card>

      <SectionLabel>EMOJI BACKGROUND</SectionLabel>
      <Card>
        <View style={styles.swatches}>
          {colors.map((col) => {
            const on = col.toLowerCase() === draft.bg.toLowerCase();
            return (
              <Pressable
                key={col}
                accessibilityRole="button"
                accessibilityLabel={col === theme ? "Theme colour" : col}
                accessibilityState={{ selected: on }}
                onPress={() => pickBg(col)}
                style={({ pressed }) => [
                  styles.swatch,
                  {
                    backgroundColor: col,
                    borderColor: on ? c.foreground : "transparent",
                  },
                  pressedStyle(pressed),
                ]}
              >
                {current ? (
                  <Text style={styles.swatchEmoji}>{on ? current : ""}</Text>
                ) : null}
              </Pressable>
            );
          })}
        </View>
      </Card>

      <View style={styles.buttons}>
        {draft.kind !== "initials" ? (
          <NativeButton
            label={initialsOf(avatar.name) ? "Use initials" : "Use the owl"}
            variant="plain"
            onPress={() => edit({ kind: "initials", emoji: null })}
          />
        ) : null}
        {hasPhoto ? (
          <NativeButton
            label="Remove photo"
            variant="plain"
            destructive
            onPress={removePhoto}
          />
        ) : null}
      </View>
    </SheetScrollView>
  );
}

const styles = StyleSheet.create({
  preview: { alignItems: "center", gap: 10, paddingTop: 4 },
  name: { fontSize: 20, fontWeight: "600" },
  buttons: {
    flexDirection: "row",
    justifyContent: "center",
    flexWrap: "wrap",
    gap: 10,
  },
  grid: { flexDirection: "row", flexWrap: "wrap", padding: 8 },
  cell: {
    width: "12.5%",
    aspectRatio: 1,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
  },
  emoji: { fontSize: 28 },
  swatches: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    padding: 14,
    justifyContent: "center",
  },
  swatch: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 2.5,
    alignItems: "center",
    justifyContent: "center",
  },
  swatchEmoji: { fontSize: 18 },
  input: {
    fontSize: 17,
    padding: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
