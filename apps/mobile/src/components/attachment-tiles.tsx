import { Image } from "expo-image";
import { ActivityIndicator, Pressable, Text, View } from "react-native";

import { Link } from "@/components/menu-link";
import { PickMenu } from "@/components/native/pick-menu";
import { SymbolView } from "@/components/symbol";
import {
  type Attachment,
  type AttachOwner,
  imageSource,
  isLocalPdf,
  localPdfName,
} from "@/lib/attachments";
import { haptic } from "@/lib/haptics";
import { useColors } from "@/lib/theme";

import { styles } from "./attachment-tiles.styles";

export type LocalPhoto = { key: string; uri: string; status?: string };

export function SavedPhoto(props: {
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

export function LocalTile(props: {
  p: LocalPhoto;
  onRotate?: (key: string) => void;
  onCrop?: (key: string) => void;
  onRemove?: (key: string) => void;
}) {
  const c = useColors();
  const { p } = props;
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

export function Pdf({ name }: { name: string }) {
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
