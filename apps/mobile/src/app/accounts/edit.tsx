import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { SheetScrollView } from "@/components/sheet-scroll";
import {
  Card,
  ColorPicker,
  EntityIcon,
  Field,
  IconPicker,
  SectionLabel,
  SheetHeader,
  ui,
} from "@/components/ui";
import { CURRENCY_SYMBOL, fromAmount, toAmount } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { ACCOUNT_TYPES, type AccountType } from "@/lib/icons";
import { useSaveAccount } from "@/lib/manage";
import { handBack, idOf } from "@/lib/pick-return";
import { rippleClip, useRipple } from "@/lib/press";
import { useAccounts } from "@/lib/queries";
import { useSaveGuard } from "@/lib/save-guard";
import { useColors } from "@/lib/theme";

/** Add or edit a payment method. */
export default function EditAccount() {
  const c = useColors();
  const ripple = useRipple();
  const p = useLocalSearchParams<{ id?: string; pick?: string }>();
  const id = Number(p.id) || 0;
  const existing = useAccounts().data?.accounts.find((a) => a.id === id);
  const save = useSaveAccount();

  const [name, setName] = useState("");
  const [type, setType] = useState<AccountType>("bank");
  const [icon, setIcon] = useState("landmark");
  const [color, setColor] = useState("#2563eb");
  const [opening, setOpening] = useState("");
  const [owes, setOwes] = useState(false);
  const filled = useRef(false);

  useEffect(() => {
    if (!existing || filled.current) return;
    filled.current = true;
    setName(existing.name);
    setType(existing.type);
    setIcon(existing.icon);
    setColor(existing.color);
    setOpening(
      existing.openingBalance ? fromAmount(existing.openingBalance) : "",
    );
    setOwes(existing.openingBalance < 0);
  }, [existing]);

  const pickType = (t: (typeof ACCOUNT_TYPES)[number]) => {
    haptic("select");
    setType(t.value);
    // Follow the type's look until the user picks their own.
    if (!id) {
      setIcon(t.icon);
      setColor(t.color);
    }
    if (t.value === "credit_card") setOwes(true);
  };

  const guard = useSaveGuard();
  const missing = !name.trim() ? guard.need("name", "Add a name") : null;
  const submit = () => {
    if (!guard.ok(missing)) return;
    const paise = toAmount(opening);
    save.mutate(
      {
        id: id || undefined,
        name: name.trim(),
        type,
        icon,
        color,
        openingBalance: owes ? -paise : paise,
      },
      {
        onSuccess: (row) => {
          if (!id) handBack(p.pick, idOf(row));
          router.back();
        },
      },
    );
  };

  return (
    <SheetScrollView
      style={{ backgroundColor: c.background }}
      contentContainerStyle={ui.sheet}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
      contentInsetAdjustmentBehavior="automatic"
      keyboardDismissMode="interactive"
    >
      <SheetHeader
        title={id ? "Edit payment method" : "New payment method"}
        saving={save.isPending}
        onSave={submit}
      />
      <View style={{ alignItems: "center", paddingVertical: 4 }}>
        <EntityIcon icon={icon} color={color} size={64} />
      </View>
      <Card>
        <Field
          ref={guard.ref("name")}
          label="NAME"
          error={guard.error("name", missing)}
          value={name}
          onChangeText={setName}
          placeholder="HDFC savings, Cash, Amex…"
          maxLength={40}
          autoFocus={!id}
        />
      </Card>

      <SectionLabel>TYPE</SectionLabel>
      <View style={styles.chips}>
        {ACCOUNT_TYPES.map((t) => {
          const on = t.value === type;
          return (
            <Pressable
              android_ripple={ripple}
              key={t.value}
              onPress={() => pickType(t)}
              style={[
                rippleClip,
                styles.chip,
                {
                  backgroundColor: on ? c.primary : c.card,
                  borderColor: on ? "transparent" : c.border,
                },
              ]}
            >
              <Text
                style={{
                  color: on ? c.onPrimary : c.foreground,
                  fontSize: 15,
                  fontWeight: "500",
                }}
              >
                {t.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <SectionLabel>OPENING BALANCE</SectionLabel>
      <Card>
        <Field
          label={
            owes
              ? `DUES WHEN YOU STARTED (${CURRENCY_SYMBOL})`
              : `BALANCE WHEN YOU STARTED (${CURRENCY_SYMBOL})`
          }
          value={opening}
          onChangeText={(v) => setOpening(v.replace(/[^0-9.]/g, ""))}
          placeholder="0"
          keyboardType="decimal-pad"
        />
        <Pressable
          android_ripple={ripple}
          onPress={() => {
            haptic("select");
            setOwes((v) => !v);
          }}
          style={[styles.toggle, { borderTopColor: c.border }]}
        >
          <Text style={{ color: c.foreground, fontSize: 16 }}>
            {owes ? "This is money I owe" : "This is money I have"}
          </Text>
          <Text style={{ color: c.primary, fontSize: 15 }}>Switch</Text>
        </Pressable>
      </Card>

      <SectionLabel>ICON</SectionLabel>
      <IconPicker value={icon} color={color} onChange={setIcon} />
      <SectionLabel>COLOUR</SectionLabel>
      <ColorPicker value={color} onChange={setColor} />
    </SheetScrollView>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  toggle: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
