import { useState } from "react";
import { Text, View } from "react-native";

import { SymbolView } from "@/components/symbol";
import {
  CURRENCY_SYMBOL,
  formatAmount,
  fromAmount,
  toAmount,
} from "@/lib/format";
import { useColors } from "@/lib/theme";

import { Button, cleanAmount, Input, Panel } from "./controls";
import { s } from "./link.styles";

type ClaimField = {
  key: string;
  label: string;
  max: number;
  hint?: string;
  placeholder?: string;
};

export function ClaimCard({
  owner,
  due,
  pending,
  blurb,
  fields,
  busy,
  onSend,
}: {
  owner: string;
  due: number | null;
  pending: { id: number; amount: number }[];
  blurb: string;
  fields: ClaimField[];
  busy: boolean;
  onSend: (
    amount: number,
    extra: Record<string, string | null>,
  ) => Promise<unknown>;
}) {
  const c = useColors();
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState(due ? fromAmount(due) : "");
  const [extra, setExtra] = useState<Record<string, string>>({});
  const paise = toAmount(amount);
  const send = async () => {
    const out: Record<string, string | null> = {};
    for (const f of fields) out[f.key] = extra[f.key]?.trim() || null;
    try {
      await onSend(paise, out);
    } catch {
      return;
    }
    setExtra({});
    setOpen(false);
  };
  return (
    <Panel>
      {pending.map((p) => (
        <View key={p.id} style={[s.pending, { backgroundColor: c.surface }]}>
          <SymbolView name="clock.fill" size={15} tintColor={c.muted} />
          <Text style={{ color: c.foreground, flex: 1, fontSize: 14 }}>
            <Text style={{ fontWeight: "700" }}>{formatAmount(p.amount)}</Text>{" "}
            reported as paid · waiting for {owner} to confirm
          </Text>
        </View>
      ))}
      {open ? (
        <View style={{ gap: 12 }}>
          <Text style={[s.h3, { color: c.foreground }]}>
            Tell {owner} you paid
          </Text>
          <Input
            label={`Amount paid (${CURRENCY_SYMBOL})`}
            keyboardType="decimal-pad"
            placeholder="0"
            value={amount}
            onChangeText={(v) => setAmount((p) => cleanAmount(v, p))}
          />
          {fields.map((f) => (
            <Input
              key={f.key}
              label={f.label}
              hint={f.hint}
              placeholder={f.placeholder}
              maxLength={f.max}
              value={extra[f.key] ?? ""}
              onChangeText={(v) => setExtra((e) => ({ ...e, [f.key]: v }))}
            />
          ))}
          <View style={{ flexDirection: "row", gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Button title="Cancel" outline onPress={() => setOpen(false)} />
            </View>
            <View style={{ flex: 2 }}>
              <Button
                title={busy ? "Sending…" : "Send"}
                onPress={send}
                disabled={paise <= 0 || busy}
              />
            </View>
          </View>
        </View>
      ) : (
        <>
          <Text style={[s.muted, { color: c.muted }]}>{blurb}</Text>
          <Button
            title="I've paid"
            symbol="checkmark.circle"
            outline
            onPress={() => setOpen(true)}
          />
        </>
      )}
    </Panel>
  );
}
