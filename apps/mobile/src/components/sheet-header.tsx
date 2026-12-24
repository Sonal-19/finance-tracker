import { router } from "expo-router";
import {
  type ComponentRef,
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { NativeButton } from "@/components/native/button";
import { SymbolView } from "@/components/symbol";
import { ANDROID } from "@/lib/platform";
import { useColors } from "@/lib/theme";

import { styles } from "./look-pickers.styles";

export function SheetHeader(props: {
  title: string;
  canSave?: boolean;
  saving?: boolean;
  onSave?: () => void;
  accessory?: ReactNode;
  onClose?: () => void;
}) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const bar = useRef<ComponentRef<typeof View>>(null);
  const [overlap, setOverlap] = useState(0);
  const top = insets.top;
  const measure = useCallback(
    () =>
      bar.current?.measureInWindow((_x, y) =>
        setOverlap(Math.max(0, Math.round(top - y))),
      ),
    [top],
  );
  useEffect(() => {
    if (!ANDROID) return;
    const t = setTimeout(measure, 450);
    return () => clearTimeout(t);
  }, [measure]);
  const canSave = props.canSave ?? true;
  const save = props.onSave ? (
    <NativeButton
      label="Save"
      size="small"
      busy={props.saving}
      disabled={!canSave}
      onPress={props.onSave}
    />
  ) : null;

  if (ANDROID)
    return (
      <View
        ref={bar}
        onLayout={measure}
        style={[styles.mHeader, { paddingTop: overlap }]}
      >
        <View style={[styles.mHandle, { backgroundColor: c.muted }]} />
        <View style={styles.mRow}>
          <Pressable
            hitSlop={12}
            onPress={() => (props.onClose ?? router.back)()}
            accessibilityRole="button"
            accessibilityLabel="Close"
            android_ripple={{ color: c.border, borderless: true, radius: 22 }}
            style={styles.mClose}
          >
            <SymbolView name="xmark" size={24} tintColor={c.foreground} />
          </Pressable>
          <View style={styles.mTitleRow}>
            <Text
              style={[styles.mTitle, { color: c.foreground }]}
              numberOfLines={1}
              accessibilityRole="header"
            >
              {props.title}
            </Text>
            {props.accessory}
          </View>
          {save}
        </View>
      </View>
    );

  return (
    <View style={styles.header}>
      <NativeButton
        label="Cancel"
        symbol="xmark"
        iconOnly
        variant="glass"
        color={c.foreground}
        onPress={() => (props.onClose ?? router.back)()}
      />
      <View style={styles.titleRow}>
        <Text
          style={[styles.headerTitle, { color: c.foreground }]}
          numberOfLines={1}
          accessibilityRole="header"
        >
          {props.title}
        </Text>
        {props.accessory}
      </View>
      {props.onSave ? (
        <NativeButton
          label="Save"
          symbol="checkmark"
          iconOnly
          busy={props.saving}
          disabled={!canSave}
          onPress={props.onSave}
        />
      ) : (
        <View style={styles.headerSpacer} />
      )}
    </View>
  );
}
