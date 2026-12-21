import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { Alert, Pressable, Text, View } from "react-native";

import { SheetScrollView } from "@/components/sheet-scroll";
import { SymbolView } from "@/components/symbol";
import { Card, ListRow, SectionLabel, SheetHeader, ui } from "@/components/ui";
import { imageSource } from "@/lib/attachments";
import { formatAmount, formatDay } from "@/lib/format";
import { pressedStyle, rippleClip, useRipple } from "@/lib/press";
import { useDeleteSettlement, usePerson } from "@/lib/split";
import { useColors } from "@/lib/theme";

/** One payment with a person: amount, date, note and its screenshot
 * (tap it for the full-screen viewer). Only the user's own can be removed. */
export default function PaymentScreen() {
  const c = useColors();
  const ripple = useRipple();
  const p = useLocalSearchParams<{ personId: string; key: string }>();
  const q = usePerson(Number(p.personId));
  const remove = useDeleteSettlement();
  const a = q.data?.activity.find(
    (x) => x.kind === "settlement" && x.key === p.key,
  );
  const s = a?.kind === "settlement" ? a.settlement : null;
  const name = q.data?.person.name ?? "";
  const shot = s?.attachments?.[0];
  const mine = s?.recordedBy === "me";

  const confirmRemove = () => {
    if (!s) return;
    Alert.alert(
      "Remove this payment?",
      `${formatAmount(s.amount)} will count in the balance with ${name} again.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Remove",
          style: "destructive",
          onPress: () =>
            remove.mutate(s.id, { onSuccess: () => router.back() }),
        },
      ],
    );
  };

  return (
    <SheetScrollView
      style={{ backgroundColor: c.background }}
      contentContainerStyle={ui.sheet}
      contentInsetAdjustmentBehavior="automatic"
    >
      <SheetHeader title="Payment" />
      {s ? (
        <>
          <View style={{ alignItems: "center", gap: 4, paddingVertical: 6 }}>
            <Text style={{ color: c.muted, fontSize: 15 }}>
              {s.direction === "received"
                ? `${name} paid you`
                : `You paid ${name}`}
            </Text>
            <Text
              style={{
                color: s.direction === "received" ? c.income : c.expense,
                fontSize: 34,
                fontWeight: "700",
                fontVariant: ["tabular-nums"],
              }}
            >
              {formatAmount(s.amount)}
            </Text>
          </View>
          <Card>
            <ListRow
              first
              symbol="calendar"
              title="Date"
              right={<Value text={formatDay(s.date)} />}
            />
            <ListRow
              symbol="person.fill"
              title="Recorded by"
              right={<Value text={mine ? "You" : name} />}
            />
            {s.note ? (
              <ListRow symbol="text.alignleft" title="Note" subtitle={s.note} />
            ) : null}
          </Card>
          {shot ? (
            <>
              <SectionLabel>PAYMENT SCREENSHOT</SectionLabel>
              <Pressable
                accessibilityRole="imagebutton"
                accessibilityLabel="Open payment screenshot"
                onPress={() =>
                  router.push({
                    pathname: "/attachments",
                    params: { photo: JSON.stringify(shot) },
                  })
                }
                android_ripple={ripple}
                style={({ pressed }) => [
                  rippleClip,
                  pressedStyle(pressed, 0.8),
                ]}
              >
                <Image
                  source={imageSource(shot)}
                  style={{
                    width: "100%",
                    height: 280,
                    borderRadius: 12,
                    backgroundColor: c.card,
                  }}
                  contentFit="contain"
                />
              </Pressable>
            </>
          ) : null}
          {mine ? (
            <Card>
              <ListRow
                first
                symbol="trash"
                title={remove.isPending ? "Removing…" : "Remove payment"}
                destructive
                onPress={remove.isPending ? undefined : confirmRemove}
              />
            </Card>
          ) : (
            <Text style={{ color: c.muted, fontSize: 13, textAlign: "center" }}>
              {name} recorded this payment, so only they can change it.
            </Text>
          )}
        </>
      ) : (
        <View style={{ alignItems: "center", paddingVertical: 40, gap: 8 }}>
          <SymbolView
            name="questionmark.circle"
            size={32}
            tintColor={c.muted}
          />
          <Text style={{ color: c.muted }}>
            {q.isLoading ? "Loading…" : "This payment isn't there any more."}
          </Text>
        </View>
      )}
    </SheetScrollView>
  );
}

function Value({ text }: { text: string }) {
  const c = useColors();
  return <Text style={{ color: c.muted, fontSize: 15 }}>{text}</Text>;
}
