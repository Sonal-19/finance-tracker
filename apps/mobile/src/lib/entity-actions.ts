import { type Href, router } from "expo-router";
import { Alert } from "react-native";

import type { ListRowProps, RowAction } from "@/components/native/rows";

import { showActionSheet } from "./action-sheet";
import {
  type Account,
  type Book,
  useAccountAction,
  useBookAction,
} from "./manage";
import { IOS } from "./platform";

export type EntityKind = "accounts" | "books";

export function useEntityActions(kind: EntityKind, onDeleted?: () => void) {
  const account = useAccountAction();
  const book = useBookAction();
  const { mutate } = kind === "accounts" ? account : book;

  const remove = (e: Account | Book) => {
    const cancel = { text: "Cancel", style: "cancel" } as const;
    if (e.usage > 0)
      return Alert.alert(
        `Can't delete ${e.name}`,
        "It has history, so it can only be archived.",
        e.status === "archived"
          ? undefined
          : [
              cancel,
              {
                text: "Archive",
                onPress: () => mutate({ id: e.id, action: "archive" }),
              },
            ],
      );
    Alert.alert(`Delete ${e.name}?`, "This can't be undone.", [
      cancel,
      {
        text: "Delete",
        style: "destructive",
        onPress: () =>
          mutate({ id: e.id, action: "delete" }, { onSuccess: onDeleted }),
      },
    ]);
  };

  return (e: Account | Book): RowAction[] => {
    const edit: RowAction = {
      title: "Edit",
      icon: "pencil",
      onPress: () => router.push(`/${kind}/edit?id=${e.id}` as Href),
    };
    if (e.defaultSince) return [edit];
    return [
      edit,
      ...(e.status === "archived"
        ? [
            {
              title: "Restore",
              icon: "arrow.uturn.backward" as const,
              onPress: () => mutate({ id: e.id, action: "restore" }),
            },
          ]
        : [
            {
              title: "Make default",
              icon: "checkmark.circle" as const,
              onPress: () => mutate({ id: e.id, action: "default" }),
            },
            {
              title: "Archive",
              icon: "tray" as const,
              onPress: () => mutate({ id: e.id, action: "archive" }),
            },
          ]),
      {
        title: "Delete",
        icon: "trash",
        destructive: true,
        onPress: () => remove(e),
      },
    ];
  };
}

// Touch and hold: a menu with a preview on iOS, a bottom sheet on Android.
export function holdProps(
  title: string,
  actions: RowAction[],
): Pick<ListRowProps, "menu" | "menuTitle" | "preview" | "onLongPress"> {
  if (IOS) return { menu: actions, menuTitle: title, preview: true };
  return {
    onLongPress: () =>
      showActionSheet(
        {
          title,
          options: [...actions.map((a) => a.title), "Cancel"],
          cancelButtonIndex: actions.length,
          destructiveButtonIndex: actions.flatMap((a, i) =>
            a.destructive ? [i] : [],
          ),
        },
        (i) => actions[i]?.onPress(),
      ),
  };
}
