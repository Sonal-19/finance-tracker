import * as Clipboard from "expo-clipboard";
import { router, Stack } from "expo-router";
import { type ReactNode, useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  type TextInputProps,
  View,
} from "react-native";
import { OwlLoader } from "@/components/owl";
import { PasswordInput } from "@/components/password-input";
import { PullRefresh } from "@/components/pull-refresh";
import { Qr } from "@/components/share/qr";
import { SymbolView } from "@/components/symbol";
import {
  CURRENCY_SYMBOL,
  formatAmount,
  fromAmount,
  toAmount,
} from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { useColors } from "@/lib/theme";
import { QR_COLORS } from "$/lib/utils/theme";
import { upiLink } from "$/lib/utils/upi";

// The parts both public link screens share (`app/s/[token].tsx`,
// `app/p/[token].tsx`): the frame, the UPI pay card and "I've paid".

/** Loading, "not available" and the password step, else `children(data)`. */
export function LinkFrame<T extends { locked: boolean; ownerName: string }>({
  title,
  query,
  onUnlock,
  children,
}: {
  title: string;
  query: {
    data: T | undefined;
    isPending: boolean;
    error: Error | null;
    refetch: () => unknown;
  };
  onUnlock: (password: string) => Promise<unknown>;
  children: (data: Extract<T, { locked: false }>) => ReactNode;
}) {
  const c = useColors();
  const { data, isPending, error } = query;
  return (
    <>
      <Stack.Screen
        options={{
          title,
          // Opened cold from a link: nothing to go back to, so Done leaves
          // for the app's start (Home, or the welcome pages).
          headerLeft: router.canGoBack()
            ? undefined
            : () => (
                <Pressable onPress={() => router.replace("/")} hitSlop={10}>
                  <Text style={{ color: c.primary, fontSize: 17 }}>Done</Text>
                </Pressable>
              ),
        }}
      />
      <ScrollView
        style={{ backgroundColor: c.background }}
        contentContainerStyle={s.screen}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        refreshControl={<PullRefresh onRefresh={query.refetch} />}
      >
        {isPending ? (
          <OwlLoader style={{ marginTop: 80 }} />
        ) : error || !data ? (
          <View style={s.center}>
            <SymbolView name="xmark.circle" size={34} tintColor={c.muted} />
            <Text style={[s.h2, { color: c.foreground }]}>
              This link isn't available
            </Text>
            <Text style={[s.muted, { color: c.muted, textAlign: "center" }]}>
              {error?.message ?? "It may have expired or been deleted."}
            </Text>
          </View>
        ) : data.locked ? (
          <Unlock ownerName={data.ownerName} onUnlock={onUnlock} />
        ) : (
          children(data as Extract<T, { locked: false }>)
        )}
      </ScrollView>
    </>
  );
}

function Unlock({
  ownerName,
  onUnlock,
}: {
  ownerName: string;
  onUnlock: (password: string) => Promise<unknown>;
}) {
  const c = useColors();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const open = async () => {
    if (!password || busy) return;
    setBusy(true);
    setError(null);
    try {
      await onUnlock(password);
      haptic("success");
    } catch (e) {
      haptic("error");
      setError(e instanceof Error ? e.message : "Couldn't open the page");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Panel>
      <View style={[s.badge, { backgroundColor: c.accent }]}>
        <SymbolView name="lock.fill" size={22} tintColor={c.accentText} />
      </View>
      <Text style={[s.h2, { color: c.foreground }]}>
        This page is protected
      </Text>
      <Text style={[s.muted, { color: c.muted }]}>
        Enter the password {ownerName} gave you.
      </Text>
      <PasswordInput
        value={password}
        onChangeText={setPassword}
        placeholder="Password"
        autoFocus
        maxLength={64}
        onSubmitEditing={open}
        returnKeyType="go"
      />
      {error ? (
        <Text style={{ color: c.destructive, fontSize: 14 }}>{error}</Text>
      ) : null}
      <Button
        title={busy ? "Checking…" : "Open"}
        onPress={open}
        disabled={!password || busy}
      />
    </Panel>
  );
}

/** A rounded card with padding (the web's `rounded-3xl border bg-card p-5`). */
export function Panel({ children }: { children: ReactNode }) {
  const c = useColors();
  return (
    <View style={[s.panel, { backgroundColor: c.card, borderColor: c.border }]}>
      {children}
    </View>
  );
}

export function Button({
  title,
  onPress,
  disabled,
  outline,
  symbol,
}: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  outline?: boolean;
  symbol?: Parameters<typeof SymbolView>[0]["name"];
}) {
  const c = useColors();
  const fg = outline ? c.foreground : c.onPrimary;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        s.button,
        outline
          ? { borderWidth: 1, borderColor: c.border, backgroundColor: c.card }
          : { backgroundColor: c.primary },
        (pressed || disabled) && { opacity: disabled ? 0.45 : 0.75 },
      ]}
    >
      {symbol ? <SymbolView name={symbol} size={16} tintColor={fg} /> : null}
      <Text style={{ color: fg, fontSize: 16, fontWeight: "600" }}>
        {title}
      </Text>
    </Pressable>
  );
}

/** A labelled input on a surface tile. */
export function Input(
  props: TextInputProps & { label: string; hint?: string },
) {
  const c = useColors();
  const { label, hint, style, ...rest } = props;
  return (
    <View style={{ gap: 4 }}>
      <Text style={[s.label, { color: c.muted }]}>{label}</Text>
      <TextInput
        placeholderTextColor={c.muted}
        {...rest}
        style={[
          s.input,
          { backgroundColor: c.surface, color: c.foreground },
          style,
        ]}
      />
      {hint ? (
        <Text style={{ color: c.muted, fontSize: 12 }}>{hint}</Text>
      ) : null}
    </View>
  );
}

/** Rupees as typed: digits and up to two decimals. */
const cleanAmount = (v: string, prev: string) => {
  const t = v.replace(/[^\d.]/g, "");
  return /^\d{0,8}(\.\d{0,2})?$/.test(t) ? t : prev;
};

/** A UPI QR and a copyable UPI ID. Never a `upi://` button (NPCI blocks
 * payments started from links); the amount only fills the QR. */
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
          <Qr value={link} size={180} />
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
        onPress={async () => {
          await Clipboard.setStringAsync(upi.id);
          haptic("success");
          setCopied(true);
          setTimeout(() => setCopied(false), 1600);
        }}
        style={s.copy}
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

type ClaimField = {
  key: string;
  label: string;
  max: number;
  hint?: string;
  placeholder?: string;
};

/** Reports still waiting for the owner, then "I've paid" and its form.
 * Sending only tells the owner; nothing changes until they confirm. */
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
  /** Resolves once sent; the form then closes. */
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
      return; // the mutation already said why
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

/** A small label + amount tile. */
export function Tile({
  label,
  value,
  color,
}: {
  label: string;
  value: number;
  color?: string;
}) {
  const c = useColors();
  return (
    <View style={[s.tile, { backgroundColor: c.surface }]}>
      <Text style={{ color: c.muted, fontSize: 12 }} numberOfLines={1}>
        {label}
      </Text>
      <Text
        style={[s.tabular, { color: color ?? c.foreground, fontWeight: "600" }]}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {formatAmount(value)}
      </Text>
    </View>
  );
}

/** "2026-12" → "December 2026". */
export function monthLabel(month: string) {
  const [y, m] = month.split("-").map(Number);
  const names =
    "January February March April May June July August September October November December".split(
      " ",
    );
  return `${names[(m ?? 1) - 1]} ${y}`;
}

export const s = StyleSheet.create({
  screen: { padding: 16, gap: 14, paddingBottom: 60 },
  center: {
    alignItems: "center",
    gap: 8,
    marginTop: 80,
    paddingHorizontal: 24,
  },
  panel: {
    borderRadius: 24,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 18,
    gap: 12,
  },
  badge: {
    width: 48,
    height: 48,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  h1: { fontSize: 22, fontWeight: "700" },
  h2: { fontSize: 18, fontWeight: "700" },
  h3: { fontSize: 16, fontWeight: "600" },
  muted: { fontSize: 14, lineHeight: 19 },
  label: { fontSize: 12, fontWeight: "600" },
  input: {
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 17,
  },
  button: {
    height: 48,
    borderRadius: 14,
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  qrWrap: { alignItems: "center" },
  // QR codes need dark on light to scan, whatever the theme (Qr draws it).
  qr: { padding: 12, borderRadius: 16, overflow: "hidden" },
  copy: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 6,
  },
  pending: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  tile: {
    flex: 1,
    borderRadius: 12,
    padding: 10,
    gap: 2,
    alignItems: "center",
  },
  tabular: { fontVariant: ["tabular-nums"] },
});
