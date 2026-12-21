import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import {
  FlatList,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { NativeButton } from "@/components/native/button";
import {
  type Attachment,
  imageSource,
  isImage,
  useAttachments,
  useDeleteAttachment,
} from "@/lib/attachments";
import { formatDayOf } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { canCrop, cropSavedPhoto } from "@/lib/photo-crop";

const kb = (n: number) =>
  n > 1024 * 1024
    ? `${(n / 1024 / 1024).toFixed(1)} MB`
    : `${Math.max(1, Math.round(n / 1024))} KB`;

/** One photo, pinch / double-tap to zoom (UIScrollView's own zooming). */
function Page({ a, w, h }: { a: Attachment; w: number; h: number }) {
  return (
    <ScrollView
      style={{ width: w, height: h }}
      contentContainerStyle={{ width: w, height: h }}
      maximumZoomScale={5}
      minimumZoomScale={1}
      bouncesZoom
      centerContent
      showsHorizontalScrollIndicator={false}
      showsVerticalScrollIndicator={false}
    >
      <Image
        source={imageSource(a)}
        style={{ width: w, height: h }}
        contentFit="contain"
        transition={200}
      />
    </ScrollView>
  );
}

/**
 * A transaction's photos, full screen on black: swipe between them, pinch
 * to zoom, remove. Params: `txnId`, `start` (index among the photos); or
 * `photo` (one attachment as JSON, e.g. a payment screenshot), view only.
 */
export default function AttachmentsViewer() {
  const p = useLocalSearchParams<{
    txnId?: string;
    /** Whose files `txnId` names: a bill's or a recurring rule's. */
    owner?: "split" | "recurring";
    start?: string;
    photo?: string;
  }>();
  const single = p.photo ? (JSON.parse(p.photo) as Attachment) : null;
  const txnId = single ? 0 : Number(p.txnId);
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const owner = p.owner ?? "transaction";
  const q = useAttachments(txnId, owner);
  const photos = single ? [single] : (q.data ?? []).filter(isImage);
  const [index, setIndex] = useState(Number(p.start) || 0);
  const del = useDeleteAttachment(txnId, owner);
  const current = photos[Math.min(index, photos.length - 1)];

  return (
    <View style={styles.root}>
      <FlatList
        data={photos}
        keyExtractor={(a) => String(a.id)}
        horizontal
        pagingEnabled
        initialScrollIndex={Math.min(index, Math.max(0, photos.length - 1))}
        getItemLayout={(_, i) => ({
          length: width,
          offset: width * i,
          index: i,
        })}
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={(e) => {
          const i = Math.round(e.nativeEvent.contentOffset.x / width);
          if (i !== index) haptic("select");
          setIndex(i);
        }}
        renderItem={({ item }) => <Page a={item} w={width} h={height} />}
      />
      <View style={[styles.top, { paddingTop: insets.top + 6 }]}>
        <NativeButton
          label="Close"
          symbol="xmark"
          iconOnly
          variant="glass"
          scheme="dark"
          color="white"
          onPress={() => router.back()}
        />
        <Text style={styles.counter}>
          {photos.length > 1 ? `${index + 1} of ${photos.length}` : ""}
        </Text>
        {current && !single ? (
          <View style={styles.actions}>
            {canCrop ? (
              <NativeButton
                label="Crop this photo"
                symbol="crop"
                iconOnly
                variant="glass"
                scheme="dark"
                color="white"
                onPress={() => void cropSavedPhoto(txnId, current, owner)}
              />
            ) : null}
            <NativeButton
              label="Remove this file"
              symbol="trash"
              iconOnly
              variant="glass"
              scheme="dark"
              color="white"
              onPress={() =>
                del(current.id, () => {
                  if (photos.length <= 1) router.back();
                  else setIndex((i) => Math.max(0, i - 1));
                })
              }
            />
          </View>
        ) : (
          // Keeps the counter centred; nothing to press here.
          <View style={styles.spacer} />
        )}
      </View>
      {current ? (
        <View style={[styles.bottom, { paddingBottom: insets.bottom + 10 }]}>
          <Text style={styles.meta} numberOfLines={1}>
            {current.fileName}
          </Text>
          <Text style={styles.sub}>
            {kb(current.size)} · added {formatDayOf(current.createdAt)}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#000" },
  top: {
    position: "absolute",
    top: 0,
    zIndex: 10,
    left: 0,
    right: 0,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
  },
  spacer: { width: 48, height: 48 },
  actions: { flexDirection: "row", gap: 10 },
  counter: { color: "#fff", fontSize: 15, fontWeight: "600" },
  bottom: {
    position: "absolute",
    zIndex: 10,
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 20,
    paddingTop: 12,
    backgroundColor: "rgba(0,0,0,0.45)",
    gap: 2,
  },
  meta: { color: "#fff", fontSize: 15, fontWeight: "600" },
  sub: { color: "rgba(255,255,255,0.7)", fontSize: 13 },
});
