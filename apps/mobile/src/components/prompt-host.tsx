import { withAlpha } from "$/lib/utils/theme";
import { useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { PasswordInput } from "@/components/password-input";
import { useRipple } from "@/lib/press";
import { usePrompt } from "@/lib/prompt";
import { useColors } from "@/lib/theme";

/**
 * Android's text prompt (`lib/prompt.ts`): a Material 3 dialog with one
 * field, Cancel and the action. Mounted once in the root layout; iOS uses
 * `Alert.prompt` and never opens it.
 */
export function PromptHost() {
  const c = useColors();
  const iconRipple = useRipple({ borderless: true });
  const req = usePrompt((s) => s.open);
  const [value, setValue] = useState("");
  // Each new prompt starts from its own initial text.
  const [shownFor, setShownFor] = useState<typeof req | undefined>(undefined);
  if (shownFor !== req) {
    setShownFor(req);
    setValue(req?.initial ?? "");
  }
  const close = () => usePrompt.setState({ open: null });
  const submit = () => {
    const r = req;
    close();
    r?.onSubmit(value);
  };
  const fieldStyle = [
    styles.field,
    { color: c.foreground, borderColor: c.primary },
  ];
  return (
    <Modal
      visible={!!req}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={close}
    >
      <KeyboardAvoidingView
        behavior="padding"
        // Material's scrim is black at 32% in every theme.
        style={[styles.scrim, { backgroundColor: withAlpha("#000000", 0.32) }]}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={close} />
        <View style={[styles.dialog, { backgroundColor: c.card }]}>
          <Text style={[styles.title, { color: c.foreground }]}>
            {req?.title}
          </Text>
          {req?.message ? (
            <Text style={[styles.message, { color: c.muted }]}>
              {req.message}
            </Text>
          ) : null}
          {req?.secure ? (
            <PasswordInput
              value={value}
              onChangeText={setValue}
              autoFocus
              onSubmitEditing={submit}
              style={fieldStyle}
            />
          ) : (
            <TextInput
              value={value}
              onChangeText={setValue}
              autoFocus
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType={req?.keyboardType ?? "default"}
              onSubmitEditing={submit}
              placeholderTextColor={c.muted}
              style={fieldStyle}
            />
          )}
          <View style={styles.buttons}>
            <Pressable
              android_ripple={iconRipple}
              onPress={close}
              hitSlop={8}
              style={styles.button}
            >
              <Text style={[styles.buttonText, { color: c.primary }]}>
                Cancel
              </Text>
            </Pressable>
            <Pressable
              android_ripple={iconRipple}
              onPress={submit}
              hitSlop={8}
              style={styles.button}
            >
              <Text
                style={[
                  styles.buttonText,
                  { color: req?.destructive ? c.destructive : c.primary },
                ]}
              >
                {req?.submitLabel}
              </Text>
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: {
    flex: 1,
    justifyContent: "center",
    padding: 28,
  },
  dialog: { borderRadius: 28, padding: 24, gap: 14 },
  title: { fontSize: 22, fontWeight: "500" },
  message: { fontSize: 14, lineHeight: 20 },
  field: {
    borderWidth: 2,
    borderRadius: 6,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
  },
  buttons: { flexDirection: "row", justifyContent: "flex-end", gap: 8 },
  button: { paddingHorizontal: 12, paddingVertical: 10 },
  buttonText: { fontSize: 15, fontWeight: "600" },
});
