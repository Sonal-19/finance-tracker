import { QR_COLORS } from "$/lib/utils/theme-tokens";
import { upiLink } from "$/lib/utils/upi";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";

import { Qr } from "@/components/share/qr";
import { SymbolView } from "@/components/symbol";
import { copyText } from "@/lib/clipboard";
import { CURRENCY_SYMBOL, fromAmount, toAmount } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { rippleClip, useRipple } from "@/lib/press";
import { useColors } from "@/lib/theme";

import { cleanAmount, Input, Panel } from "./controls";
import { s } from "./link.styles";

// Never a `upi://` button: NPCI blocks payments started from links.
export function PayCard({
  upi,
  due,
  note,
}: {
  upi: { id: string; payeeName: string };
  due: number | null;
  note: string;
}) {
  const c = useColors();
  const ripple = useRipple();
  const [text, setText] = useState(due ? fromAmount(due) : "");
  const [copied, setCopied] = useState(false);
  const link = upiLink({ ...upi, amount: toAmount(text), note });
  return (
    <Panel>
      <Text style={[s.h3, { color: c.foreground }]}>Pay {upi.payeeName}</Text>
      <Text style={[s.muted, { color: c.muted }]}>
        Scan this QR code from another phone's UPI app, or copy the UPI ID.
      </Text>
      <View style={s.qrWrap}>
        <View style={[s.qr, { backgroundColor: QR_COLORS.bg }]}>
          <Qr value={link} size={204} />
        </View>
      </View>
      <Input
        label={`Amount (${CURRENCY_SYMBOL})`}
        hint="Leave empty to type it in your UPI app."
        keyboardType="decimal-pad"
        placeholder="0"
        value={text}
        onChangeText={(v) => setText((p) => cleanAmount(v, p))}
      />
      <Pressable
        android_ripple={ripple}
        onPress={() => {
          copyText(upi.id);
          haptic("success");
          setCopied(true);
          setTimeout(() => setCopied(false), 1600);
        }}
        style={[s.copy, rippleClip]}
      >
        <Text style={{ color: c.foreground, fontSize: 15 }} numberOfLines={1}>
          {upi.id}
        </Text>
        <SymbolView
          name={copied ? "checkmark.circle.fill" : "doc.on.doc"}
          size={15}
          tintColor={copied ? c.income : c.muted}
        />
      </Pressable>
    </Panel>
  );
}
