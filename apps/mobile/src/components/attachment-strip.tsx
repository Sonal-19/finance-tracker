import { Image } from "expo-image";
import { router } from "expo-router";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SymbolView } from "@/components/symbol";
import { showActionSheet } from "@/lib/action-sheet";
import {
  type Attachment,
  imageSource,
  isImage,
  isLocalPdf,
  localPdfName,
  MAX_ATTACHMENTS,
  openFile,
} from "@/lib/attachments";
import { haptic } from "@/lib/haptics";
import { useColors } from "@/lib/theme";

const SIZE = 84;

/** A local photo (or shared PDF) not saved yet (add sheet) or still uploading. */
export type LocalPhoto = { key: string; uri: string; status?: string };

/**
 * A row of file thumbnails: saved files (tap opens the viewer, PDFs open in
 * the system viewer), local photos waiting to upload, and an Add tile.
 */
export function AttachmentStrip(props: {
  txnId?: number;
  saved: Attachment[];
  local: LocalPhoto[];
  onAdd?: () => void;
  /** Long press / × on a local photo. */
  onRemoveLocal?: (key: string) => void;
  onRotateLocal?: (key: string) => void;
  onLongPressSaved?: (a: Attachment) => void;
  /** Crop a local photo / a saved one (the scan screen's crop editor). */
  onCropLocal?: (key: string) => void;
  onCropSaved?: (a: Attachment) => void;
  loading?: boolean;
}) {
  const c = useColors();
  const count = props.saved.length + props.local.length;
  const images = props.saved.filter(isImage);
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.strip}
    >
      {props.saved.map((a) => (
        <Pressable
          key={a.id}
          onPress={() => {
            haptic("tap");
            if (!isImage(a)) return void openFile(a);
            router.push({
              pathname: "/attachments",
              params: {
                txnId: String(props.txnId ?? 0),
                start: String(images.indexOf(a)),
              },
            });
          }}
          onLongPress={
            props.onLongPressSaved || (props.onCropSaved && isImage(a))
              ? () => {
                  haptic("medium");
                  const crop = isImage(a) ? props.onCropSaved : undefined;
                  const remove = props.onLongPressSaved;
                  if (!crop) return remove?.(a);
                  if (!remove) return crop(a);
                  showActionSheet(
                    {
                      options: ["Crop", "Remove", "Cancel"],
                      destructiveButtonIndex: 1,
                      cancelButtonIndex: 2,
                    },
                    (i) => {
                      if (i === 0) crop(a);
                      else if (i === 1) remove(a);
                    },
                  );
                }
              : undefined
          }
          accessibilityRole="imagebutton"
          accessibilityLabel={a.fileName}
          style={({ pressed }) => [
            styles.tile,
            { backgroundColor: c.card, opacity: pressed ? 0.8 : 1 },
          ]}
        >
          {isImage(a) ? (
            <Image
              source={imageSource(a)}
              style={styles.fill}
              contentFit="cover"
              transition={150}
              recyclingKey={`${a.id}-${a.v}`}
            />
          ) : (
            <View style={styles.pdf}>
              <SymbolView
                name="doc.richtext.fill"
                size={28}
                tintColor={c.expense}
              />
              <Text
                style={[styles.pdfName, { color: c.muted }]}
                numberOfLines={2}
              >
                {a.fileName}
              </Text>
            </View>
          )}
          {props.onCropSaved && isImage(a) ? (
            <CropButton onPress={() => props.onCropSaved?.(a)} />
          ) : null}
        </Pressable>
      ))}
      {props.local.map((p) => {
        // A PDF shared in: its name, no rotate or crop.
        const pdf = isLocalPdf(p.uri);
        return (
          <View key={p.key} style={[styles.tile, { backgroundColor: c.card }]}>
            {pdf ? (
              <View style={styles.pdf}>
                <SymbolView
                  name="doc.richtext.fill"
                  size={28}
                  tintColor={c.expense}
                />
                <Text
                  style={[styles.pdfName, { color: c.muted }]}
                  numberOfLines={2}
                >
                  {localPdfName(p.uri)}
                </Text>
              </View>
            ) : (
              <Image
                source={{ uri: p.uri }}
                style={styles.fill}
                contentFit="cover"
              />
            )}
            {p.status ? (
              <View style={styles.badge}>
                {p.status === "failed" ? (
                  <SymbolView
                    name="exclamationmark.triangle.fill"
                    size={14}
                    tintColor="#fbbf24"
                  />
                ) : (
                  <ActivityIndicator size="small" color="#fff" />
                )}
              </View>
            ) : null}
            {props.onRotateLocal && !p.status && !pdf ? (
              <Pressable
                hitSlop={8}
                onPress={() => props.onRotateLocal?.(p.key)}
                style={[styles.corner, styles.left]}
                accessibilityLabel="Rotate"
              >
                <SymbolView
                  name="rotate.right.fill"
                  size={14}
                  tintColor="#fff"
                />
              </Pressable>
            ) : null}
            {props.onCropLocal && !p.status && !pdf ? (
              <CropButton onPress={() => props.onCropLocal?.(p.key)} />
            ) : null}
            {props.onRemoveLocal && !p.status ? (
              <Pressable
                hitSlop={8}
                onPress={() => {
                  haptic("tap");
                  props.onRemoveLocal?.(p.key);
                }}
                style={[styles.corner, styles.right]}
                accessibilityLabel="Remove"
              >
                <SymbolView
                  name="xmark"
                  size={12}
                  tintColor="#fff"
                  weight="bold"
                />
              </Pressable>
            ) : null}
          </View>
        );
      })}
      {props.loading && !count ? (
        <View style={[styles.tile, styles.center, { backgroundColor: c.card }]}>
          <ActivityIndicator />
        </View>
      ) : null}
      {props.onAdd && count < MAX_ATTACHMENTS ? (
        <Pressable
          onPress={props.onAdd}
          accessibilityRole="button"
          accessibilityLabel="Attach a bill or receipt"
          style={({ pressed }) => [
            styles.tile,
            styles.center,
            styles.add,
            { borderColor: c.border, opacity: pressed ? 0.6 : 1 },
          ]}
        >
          <SymbolView name="paperclip" size={22} tintColor={c.primary} />
          <Text style={{ color: c.primary, fontSize: 13, fontWeight: "600" }}>
            {count ? "Add" : "Attach"}
          </Text>
        </Pressable>
      ) : null}
    </ScrollView>
  );
}

function CropButton(props: { onPress: () => void }) {
  return (
    <Pressable
      hitSlop={8}
      onPress={() => {
        haptic("tap");
        props.onPress();
      }}
      style={[styles.corner, styles.bottomLeft]}
      accessibilityRole="button"
      accessibilityLabel="Crop"
    >
      <SymbolView name="crop" size={13} tintColor="#fff" />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  strip: { gap: 10, paddingVertical: 2 },
  tile: {
    width: SIZE,
    height: SIZE * 1.25,
    borderRadius: 12,
    overflow: "hidden",
  },
  fill: { width: "100%", height: "100%" },
  center: { alignItems: "center", justifyContent: "center", gap: 4 },
  add: { borderWidth: 1.5, borderStyle: "dashed" },
  pdf: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    padding: 6,
  },
  pdfName: { fontSize: 10, textAlign: "center" },
  badge: {
    position: "absolute",
    bottom: 6,
    right: 6,
    backgroundColor: "rgba(0,0,0,0.55)",
    borderRadius: 10,
    padding: 3,
  },
  corner: {
    position: "absolute",
    top: 5,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: "rgba(0,0,0,0.55)",
    alignItems: "center",
    justifyContent: "center",
  },
  left: { left: 5 },
  bottomLeft: { left: 5, top: undefined, bottom: 5 },
  right: { right: 5 },
});
