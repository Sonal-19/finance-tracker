import {
  Column,
  ListItem,
  ModalBottomSheet,
  type ModalBottomSheetRef,
  Text,
} from "@expo/ui/jetpack-compose";
import {
  clickable,
  fillMaxWidth,
  padding,
} from "@expo/ui/jetpack-compose/modifiers";
import { useState } from "react";
import { StyleSheet } from "react-native";

import { ThemedHost } from "@/components/native/themed-host";
import { useActionSheet } from "@/lib/action-sheet";
import { haptic } from "@/lib/haptics";
import { useColors } from "@/lib/theme";

/** The Android side of `showActionSheet`: a Material 3 bottom sheet with
 * one row per option (Cancel is the scrim / back / swipe down). */
export function ActionSheetHost() {
  const c = useColors();
  const req = useActionSheet((s) => s.open);
  // State, not a ref: rows' click modifiers are built during render.
  const [sheet, setSheet] = useState<ModalBottomSheetRef | null>(null);
  if (!req) return null;

  const destructive = new Set(
    Array.isArray(req.destructiveButtonIndex)
      ? req.destructiveButtonIndex
      : req.destructiveButtonIndex != null
        ? [req.destructiveButtonIndex]
        : [],
  );
  const finish = (i: number) => {
    useActionSheet.setState({ open: null });
    req.onPick(i);
  };
  const cancel = () => finish(req.cancelButtonIndex ?? -1);
  /** A row: the sheet slides away, then the pick is reported. */
  const pick = (i: number) => {
    haptic("tap");
    void sheet?.hide().then(() => finish(i));
  };

  return (
    <ThemedHost style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <ModalBottomSheet ref={setSheet} onDismissRequest={cancel}>
        <Column modifiers={[fillMaxWidth(), padding(0, 0, 0, 24)]}>
          {req.title ? (
            <Text
              color={c.foreground}
              style={{ typography: "titleMedium" }}
              modifiers={[padding(16, 4, 16, req.message ? 4 : 12)]}
            >
              {req.title}
            </Text>
          ) : null}
          {req.message ? (
            <Text
              color={c.muted}
              style={{ typography: "bodyMedium" }}
              modifiers={[padding(16, 0, 16, 12)]}
            >
              {req.message}
            </Text>
          ) : null}
          {req.options.map((label, i) =>
            i === req.cancelButtonIndex ? null : (
              <ListItem
                key={`${i}${label}`}
                colors={{
                  containerColor: c.card,
                  contentColor: destructive.has(i)
                    ? c.destructive
                    : c.foreground,
                }}
                modifiers={[clickable(() => pick(i))]}
              >
                <ListItem.HeadlineContent>
                  <Text
                    color={destructive.has(i) ? c.destructive : c.foreground}
                  >
                    {label}
                  </Text>
                </ListItem.HeadlineContent>
              </ListItem>
            ),
          )}
        </Column>
      </ModalBottomSheet>
    </ThemedHost>
  );
}
