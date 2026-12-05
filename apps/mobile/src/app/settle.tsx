import { Host, Picker, Text as SText } from "@expo/ui/swift-ui";
import { pickerStyle, tag } from "@expo/ui/swift-ui/modifiers";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { Card, Field, SheetHeader, ui } from "@/components/ui";
import {
  CURRENCY_SYMBOL,
  formatAmount,
  fromAmount,
  toAmount,
} from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { queueSettlement } from "@/lib/outbox";
import { balanceText, usePeople } from "@/lib/split";
import { useColors } from "@/lib/theme";

/**
 * Record a payment with one person: they paid you, or you paid them.
 * Queued in the outbox, so it works offline and the balance moves at once.
 * Never opens a UPI app (NPCI blocks link-started payments); it only records.
 */
export default function SettleScreen() {
  const c = useColors();
  const p = useLocalSearchParams<{ personId: string; groupId?: string }>();
  const personId = Number(p.personId);
  const person = usePeople().data?.find((x) => x.id === personId);
  const net = person?.balance.net ?? 0;

  const [direction, setDirection] = useState<"received" | "paid">("received");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const filled = useRef(false);

  // Start from what's owed, whichever way.
  useEffect(() => {
    if (!person || filled.current) return;
    filled.current = true;
    setDirection(person.balance.net < 0 ? "paid" : "received");
    if (Math.abs(person.balance.net) >= 1)
      setAmount(fromAmount(person.balance.net));
  }, [person]);

  const paise = toAmount(amount);
  const canSave = paise > 0 && !!person;
  const submit = () => {
    if (!canSave || !person) return;
    queueSettlement(
      {
        personId,
        groupId: Number(p.groupId) || null,
        direction,
        amount: paise,
        note: note.trim() || null,
      },
      person.name,
    );
    haptic("success");
    router.back();
  };

  return (
    <ScrollView
      style={{ backgroundColor: c.background }}
      contentContainerStyle={ui.sheet}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
      contentInsetAdjustmentBehavior="automatic"
      keyboardDismissMode="interactive"
    >
      <SheetHeader
        title="Settle up"
        canSave={canSave}
        saving={false}
        onSave={submit}
      />
      <View style={{ alignItems: "center", gap: 4, paddingVertical: 6 }}>
        <Text style={{ color: c.foreground, fontSize: 20, fontWeight: "600" }}>
          {person?.name ?? "…"}
        </Text>
        <Text style={{ color: c.muted, fontSize: 15 }}>{balanceText(net)}</Text>
      </View>
      <Host style={{ width: "100%", height: 36 }}>
        <Picker
          selection={direction}
          onSelectionChange={(v) => {
            haptic("select");
            setDirection(v as "received" | "paid");
          }}
          modifiers={[pickerStyle("segmented")]}
        >
          <SText modifiers={[tag("received")]}>They paid me</SText>
          <SText modifiers={[tag("paid")]}>I paid them</SText>
        </Picker>
      </Host>
      <Card>
        <Field
          label={`AMOUNT (${CURRENCY_SYMBOL})`}
          value={amount}
          onChangeText={(v) => setAmount(v.replace(/[^0-9.]/g, ""))}
          placeholder="0"
          keyboardType="decimal-pad"
          autoFocus
        />
        <View
          style={{ height: 0.5, backgroundColor: c.border, marginLeft: 16 }}
        />
        <Field
          label="NOTE"
          value={note}
          onChangeText={setNote}
          placeholder="Optional"
          maxLength={200}
        />
      </Card>
      {paise > 0 && person ? (
        <Text style={{ color: c.muted, fontSize: 14, textAlign: "center" }}>
          After this:{" "}
          {balanceText(net + (direction === "received" ? -paise : paise))}
        </Text>
      ) : null}
      {paise > 0 ? (
        <Text style={{ color: c.muted, fontSize: 13, textAlign: "center" }}>
          Records {formatAmount(paise)}; no money is moved by the app.
        </Text>
      ) : null}
    </ScrollView>
  );
}
