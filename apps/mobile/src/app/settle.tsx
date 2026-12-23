import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Alert, Pressable, Text, View } from "react-native";

import { Segmented } from "@/components/native/segmented";
import { SheetScrollView } from "@/components/sheet-scroll";
import { SymbolView } from "@/components/symbol";
import { Card, Field, SheetHeader, ui } from "@/components/ui";
import {
  CURRENCY_SYMBOL,
  formatAmount,
  fromAmount,
  toAmount,
} from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { queueSettlement } from "@/lib/outbox";
import { rippleClip, useRipple } from "@/lib/press";
import { useSaveGuard } from "@/lib/save-guard";
import { useIsGuest } from "@/lib/session";
import { balanceText, usePeople } from "@/lib/split";
import { useColors } from "@/lib/theme";

import { FtReceipts } from "../../modules/ft-native";

/**
 * Record a payment with one person: they paid you, or you paid them.
 * Queued in the outbox, so it works offline and the balance moves at once.
 * Never opens a UPI app (NPCI blocks link-started payments); it only records.
 */
export default function SettleScreen() {
  const c = useColors();
  const iconRipple = useRipple({ borderless: true });
  const ripple = useRipple();
  const p = useLocalSearchParams<{ personId: string; groupId?: string }>();
  const personId = Number(p.personId);
  const person = usePeople().data?.find((x) => x.id === personId);
  const net = person?.balance.net ?? 0;

  const [direction, setDirection] = useState<"received" | "paid">("received");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [filled, setFilled] = useState(false);
  // Files need an account (they are uploaded to it).
  const guest = useIsGuest();
  /** A picked screenshot of the payment (a local JPEG), optional. */
  const [shot, setShotState] = useState<string | null>(null);
  /** The same file for the unmount cleanup (state there is stale). */
  const shotRef = useRef<string | null>(null);
  const setShot = (uri: string | null) => {
    shotRef.current = uri;
    setShotState(uri);
  };
  const saved = useRef(false);
  // Dismissed without saving: the picked copy isn't needed any more.
  useEffect(
    () => () => {
      if (!saved.current && shotRef.current)
        FtReceipts?.removeReceiptImage(shotRef.current);
    },
    [],
  );
  const pickShot = async () => {
    if (!FtReceipts) return Alert.alert("Screenshots need the phone app");
    haptic("tap");
    try {
      const img = await FtReceipts.pickPhoto();
      if (!img) return;
      if (shot) FtReceipts.removeReceiptImage(shot);
      setShot(img.uri);
    } catch (e) {
      Alert.alert("Couldn't add the screenshot", (e as Error).message);
    }
  };
  const dropShot = () => {
    if (shot) FtReceipts?.removeReceiptImage(shot);
    setShot(null);
  };

  // Start from what's owed, whichever way (once, during render).
  if (person && !filled) {
    setFilled(true);
    setDirection(person.balance.net < 0 ? "paid" : "received");
    if (Math.abs(person.balance.net) >= 1)
      setAmount(fromAmount(person.balance.net));
  }

  const paise = toAmount(amount);
  /** Someone on the app who was paid confirms it before it counts. */
  const asks = direction === "paid" && !!person?.linkedUserId;
  const guard = useSaveGuard();
  const missing = paise <= 0 ? guard.need("amount", "Add an amount") : null;
  const submit = () => {
    if (!person || !guard.ok(missing)) return;
    queueSettlement(
      {
        personId,
        groupId: Number(p.groupId) || null,
        direction,
        amount: paise,
        note: note.trim() || null,
      },
      person.name,
      shot,
    );
    saved.current = true;
    haptic("success");
    router.back();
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
      <SheetHeader title="Settle up" saving={false} onSave={submit} />
      <View style={{ alignItems: "center", gap: 4, paddingVertical: 6 }}>
        <Text style={{ color: c.foreground, fontSize: 20, fontWeight: "600" }}>
          {person?.name ?? "…"}
        </Text>
        <Text style={{ color: c.muted, fontSize: 15 }}>{balanceText(net)}</Text>
      </View>
      <Segmented
        style={{ width: "100%", height: 36 }}
        value={direction}
        options={
          [
            { value: "received", label: "They paid me" },
            { value: "paid", label: "I paid them" },
          ] as const
        }
        onChange={(v) => {
          setDirection(v as "received" | "paid");
        }}
      />
      <Card>
        <Field
          ref={guard.ref("amount")}
          error={guard.error("amount", missing)}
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
      {guest ? null : (
        <Card>
          <Pressable
            android_ripple={ripple}
            onPress={shot ? undefined : pickShot}
            accessibilityRole="button"
            accessibilityLabel={
              shot ? "Payment screenshot" : "Add payment screenshot"
            }
            style={({ pressed }) => [
              rippleClip,
              {
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
                paddingHorizontal: 16,
                paddingVertical: 12,
                minHeight: 52,
              },
              pressed && !ripple && { backgroundColor: c.border },
            ]}
          >
            {shot ? (
              <Image
                source={{ uri: shot }}
                style={{ width: 44, height: 44, borderRadius: 8 }}
                contentFit="cover"
              />
            ) : (
              <SymbolView
                name="photo.badge.plus"
                size={22}
                tintColor={c.primary}
              />
            )}
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ color: c.foreground, fontSize: 16 }}>
                {shot ? "Payment screenshot" : "Add payment screenshot"}
              </Text>
              <Text style={{ color: c.muted, fontSize: 13 }}>
                {shot ? "Added" : "Optional, e.g. from your UPI app"}
              </Text>
            </View>
            {shot ? (
              <View style={{ flexDirection: "row", gap: 4 }}>
                <Pressable
                  android_ripple={iconRipple}
                  hitSlop={8}
                  onPress={pickShot}
                  accessibilityLabel="Change screenshot"
                  style={{ padding: 6 }}
                >
                  <SymbolView
                    name="arrow.triangle.2.circlepath"
                    size={18}
                    tintColor={c.muted}
                  />
                </Pressable>
                <Pressable
                  android_ripple={iconRipple}
                  hitSlop={8}
                  onPress={dropShot}
                  accessibilityLabel="Remove screenshot"
                  style={{ padding: 6 }}
                >
                  <SymbolView
                    name="xmark.circle.fill"
                    size={20}
                    tintColor={c.muted}
                  />
                </Pressable>
              </View>
            ) : null}
          </Pressable>
        </Card>
      )}
      {paise > 0 && person ? (
        <Text style={{ color: c.muted, fontSize: 14, textAlign: "center" }}>
          {asks ? `Once ${person.name} confirms: ` : "After this: "}
          {balanceText(net + (direction === "received" ? -paise : paise))}
        </Text>
      ) : null}
      {paise > 0 ? (
        <Text style={{ color: c.muted, fontSize: 13, textAlign: "center" }}>
          Records {formatAmount(paise)}; no money is moved by the app.
        </Text>
      ) : null}
    </SheetScrollView>
  );
}
