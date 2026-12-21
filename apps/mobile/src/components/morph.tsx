import { requireNativeView } from "expo";
import type { ReactNode } from "react";
import { type StyleProp, View, type ViewStyle } from "react-native";

import { FtMorph } from "../../modules/ft-native";

type NativeProps = {
  morphId: string;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
};

/** The iPhone's own view (modules/ft-native/ios/Morph); null on Android
 * and in builds made before it. */
const MorphView = FtMorph ? requireNativeView<NativeProps>("FtMorph") : null;

/** Ids shared by a transaction's row and its screen. */
export const txnMorph = (
  id: number,
  part: "icon" | "title" | "amount" | "meta",
) => `txn-${id}-${part}`;

/** Ids shared by a person's rows (Split tab, a group's members) and the
 * person screen. */
export const personMorph = (id: number, part: "avatar" | "balance" | "name") =>
  `person-${id}-${part}`;

/** Ids shared by a group's row on the Split tab and the group screen. */
export const groupMorph = (id: number, part: "icon" | "name") =>
  `group-${id}-${part}`;

/** Ids shared by a book's row in Books and the book screen. */
export const bookMorph = (id: number, part: "icon" | "amount" | "name") =>
  `book-${id}-${part}`;

/** A screen's own title (`PageTitle`) and the row that opens it. */
export const pageMorph = (screen: string) => `page-${screen}`;

/**
 * A shared element (Telegram-style): wrap the same thing on two screens in
 * a `Morph` with one `id` and, when one screen opens or closes over the
 * other (a tap or the back button; swipes are left alone), it flies from
 * its old place to its new one while the rest of the screen does its own
 * transition (the zoom of `Link.AppleZoom`). Wrap tightly: the flyer moves
 * this view's box, so a box wider than its content makes the move drift.
 * A plain view on Android.
 */
export function Morph(props: {
  id: string;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  if (MorphView)
    return (
      <MorphView morphId={props.id} style={props.style}>
        {props.children}
      </MorphView>
    );
  return <View style={props.style}>{props.children}</View>;
}

/** `Morph` when there's an id, else the child as is. Hugs its text (a
 * row's title box is as wide as the row). */
export function MaybeMorph(props: { id?: string; children: ReactNode }) {
  if (!props.id) return props.children;
  return (
    <Morph id={props.id} style={hug}>
      {props.children}
    </Morph>
  );
}

const hug: ViewStyle = { alignSelf: "flex-start", maxWidth: "100%" };
