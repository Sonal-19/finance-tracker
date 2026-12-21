import { Image } from "expo-image";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { Link } from "@/components/menu-link";
import { AttachMenu } from "@/components/native/attach-menu";
import { PickMenu } from "@/components/native/pick-menu";
import { SymbolView } from "@/components/symbol";
import { showActionSheet } from "@/lib/action-sheet";
import {
  type Attachment,
  type AttachOwner,
  type AttachSource,
  imageSource,
  isImage,
  isLocalPdf,
  localPdfName,
  MAX_ATTACHMENTS,
  openFile,
} from "@/lib/attachments";
import { haptic } from "@/lib/haptics";
import { rippleClip, useRipple } from "@/lib/press";
import { useColors } from "@/lib/theme";

const W = 104;
const H = 136;
const GAP = 10;

/** A local photo (or shared PDF) not saved yet (add sheet) or still uploading. */
export type LocalPhoto = { key: string; uri: string; status?: string };

/**
 * Bills and receipts as one grouped card, like Notes or Mail: a row of
 * thumbnails that snaps as it scrolls (the next one peeks in), then an
 * "Add bill or receipt" row with a native menu of sources (Scan Document ·
 * Photo Library · Choose File).
 *
 * Saved photos open the full-screen viewer with the iOS zoom (it grows out
 * of the thumbnail) and touch-and-hold for a native menu: Open, Crop,
 * Remove. Photos not saved yet carry a ••• menu: Rotate, Crop, Remove.
 */
export function AttachmentStrip(props: {
  txnId?: number;
  /** Whose files these are, for the viewer (transaction by default). */
  owner?: AttachOwner;
  saved: Attachment[];
  local: LocalPhoto[];
  onAdd?: (source: AttachSource) => void;
  onRemoveLocal?: (key: string) => void;
  onRotateLocal?: (key: string) => void;
  onRemoveSaved?: (a: Attachment) => void;
  /** Crop a local photo / a saved one (the scan screen's crop editor). */
  onCropLocal?: (key: string) => void;
  onCropSaved?: (a: Attachment) => void;
  loading?: boolean;
}) {
  const c = useColors();
  const ripple = useRipple();
  const count = props.saved.length + props.local.length;
  const images = props.saved.filter(isImage);
  const canAdd = !!props.onAdd && count < MAX_ATTACHMENTS;
  const showRow = count > 0 || (props.loading && !count);

  return (
    <View style={[styles.card, { backgroundColor: c.card }]}>
      {showRow ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          snapToInterval={W + GAP}
          decelerationRate="fast"
          contentContainerStyle={styles.strip}
        >
          {props.saved.map((a) =>
            isImage(a) ? (
              <SavedPhoto
                key={a.id}
                a={a}
                txnId={props.txnId ?? 0}
                owner={props.owner}
                index={images.indexOf(a)}
                onCrop={props.onCropSaved}
                onRemove={props.onRemoveSaved}
              />
            ) : (
              <Pressable
                android_ripple={ripple}
                key={a.id}
                onPress={() => {
                  haptic("tap");
                  void openFile(a);
                }}
                onLongPress={
                  props.onRemoveSaved
                    ? () => {
                        haptic("medium");
                        showActionSheet(
                          {
                            title: a.fileName,
                            options: ["Open", "Remove", "Cancel"],
                            destructiveButtonIndex: 1,
                            cancelButtonIndex: 2,
                          },
                          (i) => {
                            if (i === 0) void openFile(a);
                            else if (i === 1) props.onRemoveSaved?.(a);
                          },
                        );
                      }
                    : undefined
                }
                accessibilityRole="button"
                accessibilityLabel={`Open ${a.fileName}`}
                style={[
                  rippleClip,
                  styles.tile,
                  { backgroundColor: c.surface },
                ]}
              >
                <Pdf name={a.fileName} />
              </Pressable>
            ),
          )}
          {props.local.map((p) => (
            <LocalTile
              key={p.key}
              p={p}
              onRotate={props.onRotateLocal}
              onCrop={props.onCropLocal}
              onRemove={props.onRemoveLocal}
            />
          ))}
          {props.loading && !count ? (
            <View
              style={[
                styles.tile,
                styles.center,
                { backgroundColor: c.surface },
              ]}
            >
              <ActivityIndicator />
            </View>
          ) : null}
        </ScrollView>
      ) : null}
      {showRow && canAdd ? (
        <View style={[styles.rule, { backgroundColor: c.separator }]} />
      ) : null}
      {canAdd ? (
        <AttachMenu
          title={count ? "Add another" : "Add bill or receipt"}
          detail={count ? `${count} of ${MAX_ATTACHMENTS}` : undefined}
          color={c.primary}
          muted={c.muted}
          onPick={(s) => props.onAdd?.(s)}
        />
      ) : null}
    </View>
  );
}

function SavedPhoto(props: {
  a: Attachment;
  txnId: number;
  owner?: AttachOwner;
  index: number;
  onCrop?: (a: Attachment) => void;
  onRemove?: (a: Attachment) => void;
}) {
  const c = useColors();
  const { a } = props;
  return (
    <Link
      href={{
        pathname: "/attachments",
        params: {
          txnId: String(props.txnId),
          start: String(props.index),
          ...(props.owner && props.owner !== "transaction"
            ? { owner: props.owner }
            : {}),
        },
      }}
      asChild
    >
      <Link.Trigger>
        <Link.AppleZoom>
          <Pressable
            onPressIn={() => haptic("select")}
            accessibilityRole="imagebutton"
            accessibilityLabel={a.fileName}
          >
            <View style={[styles.tile, { backgroundColor: c.surface }]}>
              <Image
                source={imageSource(a)}
                style={styles.fill}
                contentFit="cover"
                transition={150}
                recyclingKey={`${a.id}-${a.v}`}
              />
            </View>
          </Pressable>
        </Link.AppleZoom>
      </Link.Trigger>
      <Link.Menu>
        {props.onCrop ? (
          <Link.MenuAction
            title="Crop"
            icon="crop"
            onPress={() => props.onCrop?.(a)}
          />
        ) : null}
        {props.onRemove ? (
          <Link.MenuAction
            title="Remove"
            icon="trash"
            destructive
            onPress={() => props.onRemove?.(a)}
          />
        ) : null}
      </Link.Menu>
    </Link>
  );
}

function LocalTile(props: {
  p: LocalPhoto;
  onRotate?: (key: string) => void;
  onCrop?: (key: string) => void;
  onRemove?: (key: string) => void;
}) {
  const c = useColors();
  const { p } = props;
  // A PDF shared in or picked from Files: its name, no rotate or crop.
  const pdf = isLocalPdf(p.uri);
  const busy = !!p.status;
  const actions = busy
    ? []
    : [
        ...(props.onRotate && !pdf
          ? [
              {
                label: "Rotate",
                icon: { ios: "rotate.right", android: "rotate_right" },
                onPress: () => props.onRotate?.(p.key),
              } as const,
            ]
          : []),
        ...(props.onCrop && !pdf
          ? [
              {
                label: "Crop",
                icon: { ios: "crop", android: "crop" },
                onPress: () => props.onCrop?.(p.key),
              } as const,
            ]
          : []),
        ...(props.onRemove
          ? [
              {
                label: "Remove",
                icon: { ios: "trash", android: "delete" },
                destructive: true,
                onPress: () => {
                  haptic("tap");
                  props.onRemove?.(p.key);
                },
              } as const,
            ]
          : []),
      ];
  return (
    <View style={[styles.tile, { backgroundColor: c.surface }]}>
      {pdf ? (
        <Pdf name={localPdfName(p.uri)} />
      ) : (
        <Image source={{ uri: p.uri }} style={styles.fill} contentFit="cover" />
      )}
      {busy ? (
        <View style={styles.badge}>
          {p.status === "failed" ? (
            <SymbolView
              name="exclamationmark.triangle.fill"
              size={14}
              tintColor={c.warning}
            />
          ) : (
            <ActivityIndicator size="small" color="white" />
          )}
        </View>
      ) : null}
      {actions.length ? (
        <PickMenu
          label="Photo options"
          icon={{ ios: "ellipsis.circle.fill", android: "more_horiz" }}
          actions={actions}
          color="white"
          size={34}
          iconSize={22}
          style={styles.more}
        />
      ) : null}
    </View>
  );
}

function Pdf({ name }: { name: string }) {
  const c = useColors();
  return (
    <View style={styles.pdf}>
      <SymbolView name="doc.richtext.fill" size={30} tintColor={c.expense} />
      <Text style={[styles.pdfName, { color: c.muted }]} numberOfLines={3}>
        {name}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 16, overflow: "hidden", borderCurve: "continuous" },
  strip: { gap: GAP, padding: 12 },
  tile: {
    width: W,
    height: H,
    borderRadius: 12,
    borderCurve: "continuous",
    overflow: "hidden",
  },
  fill: { width: "100%", height: "100%" },
  center: { alignItems: "center", justifyContent: "center" },
  rule: { height: StyleSheet.hairlineWidth, marginLeft: 46 },
  pdf: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    padding: 8,
  },
  pdfName: { fontSize: 11, textAlign: "center" },
  badge: {
    position: "absolute",
    bottom: 6,
    right: 6,
    backgroundColor: "rgba(0,0,0,0.55)",
    borderRadius: 10,
    padding: 3,
  },
  more: { position: "absolute", top: 2, right: 2 },
});
