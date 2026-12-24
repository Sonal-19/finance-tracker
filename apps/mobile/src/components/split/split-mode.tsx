import { StyleSheet, Text, View } from "react-native";

import { Segmented } from "@/components/native/segmented";
import { SectionLabel } from "@/components/ui";
import { type SplitMode, useSetSplitMode } from "@/lib/split-answers";
import { useColors } from "@/lib/theme";

const MODES: { value: SplitMode; label: string }[] = [
  { value: "trusted", label: "Trusted" },
  { value: "agree", label: "Agree first" },
];

const HINTS = {
  trusted:
    "New bills they add count in your totals and expenses at once. Dispute one if it's wrong.",
  agree:
    "New bills they add count in nothing until you agree. You can dispute them instead.",
  none: "Not chosen yet: new bills they add count in your balance at once, and in your expenses only if you add tagged expenses automatically.",
};

export function SplitModePicker(props: {
  personId: number;
  name: string;
  mode: SplitMode | null;
}) {
  const save = useSetSplitMode(props.personId);
  return (
    <SplitModeField
      name={props.name}
      mode={save.isPending ? save.variables : props.mode}
      onChange={(m) => m !== props.mode && save.mutate(m)}
    />
  );
}

export function SplitModeField(props: {
  name?: string;
  mode: SplitMode | null;
  onChange: (m: SplitMode) => void;
}) {
  const c = useColors();
  const label = props.name
    ? `WHEN ${props.name.toUpperCase()} ADDS A BILL`
    : "WHEN THEY ADD A BILL";
  return (
    <>
      <SectionLabel>{label}</SectionLabel>
      <View style={styles.box}>
        <Segmented
          style={styles.control}
          value={(props.mode ?? "") as SplitMode}
          options={MODES}
          onChange={props.onChange}
        />
        <Text style={{ color: c.muted, fontSize: 13 }}>
          {HINTS[props.mode ?? "none"]}
        </Text>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  box: { gap: 8 },
  control: { width: "100%", height: 36 },
});
