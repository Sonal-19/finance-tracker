import { router, Stack } from "expo-router";
import { type ReactNode, useState } from "react";
import { ScrollView, Text, View } from "react-native";

import { NativeButton } from "@/components/native/button";
import { OwlLoader } from "@/components/owl";
import { PasswordInput } from "@/components/password-input";
import { PullRefresh } from "@/components/pull-refresh";
import { SymbolView } from "@/components/symbol";
import { formatAmount } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { useColors } from "@/lib/theme";

import { Button, Panel } from "./controls";
import { s } from "./link.styles";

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
          headerLeft: router.canGoBack()
            ? undefined
            : () => (
                <NativeButton
                  variant="plain"
                  label="Done"
                  onPress={() => router.replace("/")}
                />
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

export function monthLabel(month: string) {
  const [y, m] = month.split("-").map(Number);
  const names =
    "January February March April May June July August September October November December".split(
      " ",
    );
  return `${names[(m ?? 1) - 1]} ${y}`;
}
