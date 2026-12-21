import { withAlpha } from "$/lib/utils/theme";
import { Image } from "expo-image";
import { Link } from "expo-router";
import { type ReactNode, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { SymbolView } from "@/components/symbol";
import { type Attachment, imageSource, openFile } from "@/lib/attachments";
import type { ShownMessage } from "@/lib/chat";
import { pressedStyle, rippleClip, useRipple } from "@/lib/press";
import { useColors } from "@/lib/theme";

const MAX_W = 240;
const kb = (n: number) =>
  n > 1024 * 1024
    ? `${(n / 1024 / 1024).toFixed(1)} MB`
    : `${Math.max(1, Math.round(n / 1024))} KB`;

/**
 * A photo or PDF sent in a chat. A photo is drawn at its own shape with no
 * bubble around it (as in Messages) and zooms into the full-screen viewer;
 * a PDF is a document row that opens in the system viewer. A queued one
 * shows the file still on this phone. `onHold` starts selecting (the
 * row's own long press can't reach under the link), and while selecting
 * nothing opens so the room's tap picks it instead.
 */
export function FileBubble(p: {
  m: ShownMessage;
  time: string;
  sender?: string | null;
  selecting: boolean;
  onHold: () => void;
}) {
  const c = useColors();
  const ripple = useRipple();
  const { m } = p;
  const file = m.attachment as Attachment | null;
  const local = m._local;
  const type = file?.contentType ?? local?.type ?? m.meta.file?.type ?? "";
  const name = file?.fileName ?? local?.name ?? m.meta.file?.name ?? "File";
  const image = type.startsWith("image/");
  const [ratio, setRatio] = useState(0.75);
  const fade = m._sync ? 0.6 : 1;

  const align = { alignItems: m.mine ? "flex-end" : "flex-start" } as const;
  const label = p.sender ? (
    <Text style={[styles.sender, { color: c.primary }]}>{p.sender}</Text>
  ) : null;

  if (image && (file || local)) {
    const h = Math.round(MAX_W / Math.min(2, Math.max(0.5, ratio)));
    const photo = (
      <View style={[styles.photo, { opacity: fade }]}>
        <Image
          source={file ? imageSource(file) : { uri: local!.uri }}
          style={{ width: MAX_W, height: h, backgroundColor: c.card }}
          contentFit="cover"
          transition={150}
          onLoad={(e) =>
            e.source.width && setRatio(e.source.width / e.source.height)
          }
          accessibilityLabel="Photo"
        />
        <View style={styles.stamp}>
          <Text style={styles.stampText}>{p.time}</Text>
        </View>
      </View>
    );
    return (
      <View style={align}>
        {label}
        {file && !p.selecting ? (
          <Link
            href={{
              pathname: "/attachments",
              params: { photo: JSON.stringify(file) },
            }}
            asChild
          >
            <Link.Trigger>
              <Link.AppleZoom>
                <Pressable onLongPress={p.onHold} delayLongPress={350}>
                  {photo}
                </Pressable>
              </Link.AppleZoom>
            </Link.Trigger>
          </Link>
        ) : (
          photo
        )}
      </View>
    );
  }

  const bubble: ReactNode = (
    <View
      style={[
        styles.doc,
        { backgroundColor: m.mine ? c.primary : c.card, opacity: fade },
      ]}
    >
      <View
        style={[
          styles.docIcon,
          {
            backgroundColor: m.mine
              ? withAlpha(c.onPrimary, 0.18)
              : withAlpha(c.primary, 0.14),
          },
        ]}
      >
        <SymbolView
          name="doc.text.fill"
          size={22}
          tintColor={m.mine ? c.onPrimary : c.primary}
        />
      </View>
      <View style={{ flexShrink: 1, gap: 2 }}>
        <Text
          style={{
            color: m.mine ? c.onPrimary : c.foreground,
            fontSize: 15,
            fontWeight: "600",
          }}
          numberOfLines={2}
        >
          {name}
        </Text>
        <Text
          style={{
            color: m.mine ? withAlpha(c.onPrimary, 0.75) : c.muted,
            fontSize: 12,
          }}
        >
          {[file ? kb(file.size) : null, "PDF", p.time]
            .filter(Boolean)
            .join(" · ")}
        </Text>
      </View>
    </View>
  );
  return (
    <View style={align}>
      {label}
      {file && !p.selecting ? (
        <Pressable
          onPress={() => void openFile(file)}
          onLongPress={p.onHold}
          delayLongPress={350}
          accessibilityRole="button"
          accessibilityLabel={`Open ${name}`}
          android_ripple={ripple}
          style={({ pressed }) => [rippleClip, pressedStyle(pressed, 0.8)]}
        >
          {bubble}
        </Pressable>
      ) : (
        bubble
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  sender: { fontSize: 13, fontWeight: "600", marginBottom: 2, marginLeft: 4 },
  photo: { borderRadius: 18, overflow: "hidden" },
  stamp: {
    position: "absolute",
    right: 8,
    bottom: 8,
    borderRadius: 10,
    paddingHorizontal: 7,
    paddingVertical: 2,
    backgroundColor: "rgba(0,0,0,0.45)",
  },
  stampText: { color: "white", fontSize: 11 },
  doc: {
    maxWidth: 260,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 18,
    padding: 10,
  },
  docIcon: {
    width: 42,
    height: 42,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
});
