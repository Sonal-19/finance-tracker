import { type ComponentRef, type Ref, useState } from "react";
import {
  Pressable,
  type StyleProp,
  StyleSheet,
  TextInput,
  type TextInputProps,
  type TextStyle,
  View,
} from "react-native";

import { SymbolView } from "@/components/symbol";
import { haptic } from "@/lib/haptics";
import { useRipple } from "@/lib/press";
import { useColors } from "@/lib/theme";

/**
 * A password field with a show/hide eye on the right. Takes the same props
 * as the TextInput it wraps (the eye replaces `secureTextEntry`).
 */
export function PasswordInput({
  ref,
  style,
  ...props
}: Omit<TextInputProps, "secureTextEntry"> & {
  ref?: Ref<ComponentRef<typeof TextInput>>;
  style?: StyleProp<TextStyle>;
}) {
  const c = useColors();
  const iconRipple = useRipple({ borderless: true });
  const [shown, setShown] = useState(false);
  return (
    <View style={styles.wrap}>
      <TextInput
        ref={ref}
        {...props}
        secureTextEntry={!shown}
        style={[style, styles.input]}
      />
      <Pressable
        android_ripple={iconRipple}
        onPress={() => {
          haptic("light");
          setShown((s) => !s);
        }}
        hitSlop={8}
        style={styles.eye}
        accessibilityRole="button"
        accessibilityLabel={shown ? "Hide password" : "Show password"}
      >
        <SymbolView
          name={shown ? "eye.slash" : "eye"}
          size={22}
          tintColor={c.muted}
        />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { justifyContent: "center" },
  input: { paddingRight: 52 },
  eye: {
    position: "absolute",
    right: 4,
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
});
