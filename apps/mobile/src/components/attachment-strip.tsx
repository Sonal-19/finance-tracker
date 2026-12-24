import { ActivityIndicator, Pressable, ScrollView, View } from "react-native";

import { AttachMenu } from "@/components/native/attach-menu";
import { showActionSheet } from "@/lib/action-sheet";
import {
  type Attachment,
  type AttachOwner,
  type AttachSource,
  isImage,
  MAX_ATTACHMENTS,
  openFile,
} from "@/lib/attachments";
import { haptic } from "@/lib/haptics";
import { rippleClip, useRipple } from "@/lib/press";
import { useColors } from "@/lib/theme";

import {
  type LocalPhoto,
  LocalTile,
  Pdf,
  SavedPhoto,
} from "./attachment-tiles";
import { GAP, styles, W } from "./attachment-tiles.styles";

export function AttachmentStrip(props: {
  txnId?: number;
  owner?: AttachOwner;
  saved: Attachment[];
  local: LocalPhoto[];
  onAdd?: (source: AttachSource) => void;
  onRemoveLocal?: (key: string) => void;
  onRotateLocal?: (key: string) => void;
  onRemoveSaved?: (a: Attachment) => void;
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
        <View style={[styles.rule, { backgroundColor: c.border }]} />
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
