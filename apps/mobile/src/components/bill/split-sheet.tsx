import type { SplitMethod } from "$/lib/utils/split-shares";
import { Modal, Text, TextInput, View } from "react-native";

import { NativeButton } from "@/components/native/button";
import { Segmented } from "@/components/native/segmented";
import { PersonAvatar } from "@/components/person-avatar";
import { CURRENCY_SYMBOL, formatAmount } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { useColors } from "@/lib/theme";

import { ChoiceRow, ListSheet, ME, METHODS } from "./split-choices";
import { styles } from "./split-choices.styles";

// A sheet can't open over the closing modal: wait for it.
const AFTER_CLOSE_MS = 350;

type Person = { id: number; name: string; linkedUserId?: number | null };

export function SplitSheet(props: {
  open: boolean;
  onClose: () => void;
  people: Person[];
  pinnedId?: number;
  chosen: string[];
  onToggle: (key: string) => void;
  method: SplitMethod;
  onMethod: (m: SplitMethod) => void;
  values: Record<string, string>;
  onValue: (key: string, v: string) => void;
  amounts: Record<string, number>;
  error?: string | null;
  note?: string;
  onAdd?: () => void;
}) {
  const c = useColors();
  const pinned = props.people.find((p) => p.id === props.pinnedId);
  const others = props.people.filter((p) => p !== pinned);
  const on = (k: string) => props.chosen.includes(k);
  const add = props.onAdd
    ? () => {
        haptic("tap");
        props.onClose();
        setTimeout(() => props.onAdd?.(), AFTER_CLOSE_MS);
      }
    : undefined;

  const row = (k: string, name: string, linked: boolean, first: boolean) => {
    const ticked = on(k);
    const amount = props.amounts[k];
    return (
      <ChoiceRow
        first={first}
        left={
          <PersonAvatar
            me={k === ME}
            personId={k === ME ? null : Number(k)}
            name={name}
            linked={linked}
            size={34}
          />
        }
        title={name}
        subtitle={ticked && amount ? formatAmount(amount) : undefined}
        on={ticked}
        mark="circle"
        onPress={() => props.onToggle(k)}
        accessory={
          ticked && props.method !== "equal" ? (
            <TextInput
              value={props.values[k] ?? ""}
              onChangeText={(v) => props.onValue(k, v.replace(/[^0-9.]/g, ""))}
              placeholder={
                props.method === "exact"
                  ? `${CURRENCY_SYMBOL}0`
                  : props.method === "percent"
                    ? "0%"
                    : "1"
              }
              placeholderTextColor={c.muted}
              keyboardType="decimal-pad"
              selectTextOnFocus
              accessibilityLabel={`${name}'s share`}
              style={[
                styles.value,
                { color: c.foreground, backgroundColor: c.surface },
              ]}
            />
          ) : null
        }
      />
    );
  };

  return (
    <Modal
      visible={props.open}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={props.onClose}
    >
      <ListSheet
        title="Split"
        placeholder="Search people"
        items={props.people}
        match={(p, q) => p.name.toLowerCase().includes(q)}
        keyOf={(p) => String(p.id)}
        onClose={props.onClose}
        onAdd={add}
        addLabel="Add person"
        top={
          <View style={styles.top}>
            <Segmented
              style={{ width: "100%", height: 36 }}
              value={props.method}
              options={METHODS}
              onChange={props.onMethod}
            />
            <Text
              style={{
                color: props.error ? c.expense : c.muted,
                fontSize: 13,
                textAlign: "center",
              }}
            >
              {props.error ?? props.note ?? " "}
            </Text>
          </View>
        }
        header={
          <>
            {row(ME, "You", true, true)}
            {pinned
              ? row(
                  String(pinned.id),
                  pinned.name,
                  !!pinned.linkedUserId,
                  false,
                )
              : null}
          </>
        }
        restLabel={pinned && others.length ? "EVERYONE ELSE" : undefined}
        rest={others}
        renderItem={(p, i) =>
          row(String(p.id), p.name, !!p.linkedUserId, i === 0)
        }
        empty={(q) =>
          add ? (
            <NativeButton
              label={`Add “${q}”`}
              symbol="person.badge.plus"
              onPress={add}
            />
          ) : null
        }
      />
    </Modal>
  );
}
