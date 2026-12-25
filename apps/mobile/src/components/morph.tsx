import { requireNativeView } from "expo";
import type { ReactNode } from "react";
import { type StyleProp, View, type ViewStyle } from "react-native";

import { FtMorph } from "../../modules/ft-native";

type NativeProps = {
  morphId: string;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
};

const MorphView = FtMorph ? requireNativeView<NativeProps>("FtMorph") : null;

export const txnMorph = (
  id: number,
  part: "icon" | "title" | "amount" | "meta",
) => `txn-${id}-${part}`;

export const personMorph = (id: number, part: "avatar" | "balance" | "name") =>
  `person-${id}-${part}`;

export const groupMorph = (id: number, part: "icon" | "name") =>
  `group-${id}-${part}`;

export const bookMorph = (id: number, part: "icon" | "amount" | "name") =>
  `book-${id}-${part}`;

export const accountMorph = (id: number, part: "icon" | "amount" | "name") =>
  `account-${id}-${part}`;

export const pageMorph = (screen: string) => `page-${screen}`;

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

export function MaybeMorph(props: { id?: string; children: ReactNode }) {
  if (!props.id) return props.children;
  return (
    <Morph id={props.id} style={hug}>
      {props.children}
    </Morph>
  );
}

const hug: ViewStyle = { alignSelf: "flex-start", maxWidth: "100%" };
