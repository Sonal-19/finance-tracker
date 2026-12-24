import { StyleSheet, Text, View } from "react-native";

import { NativeButton } from "@/components/native/button";
import { Card, Empty, SectionLabel } from "@/components/ui";
import { formatAmount, formatDayOf } from "@/lib/format";
import { useAnswerClaim } from "@/lib/links";
import { useColors } from "@/lib/theme";

import { styles } from "./claim-list.styles";

export const day = formatDayOf;

type Claim = {
  id: number;
  amount: number;
  reference: string | null;
  createdAt: unknown;
  payerName?: string | null;
  note?: string | null;
};

export function ClaimList(props: {
  kind: "book" | "person";
  claims: Claim[];
  isPending?: boolean;
}) {
  const c = useColors();
  const answer = useAnswerClaim(props.kind);
  if (!props.claims.length)
    return props.isPending ? <Empty>Loading…</Empty> : null;
  return (
    <>
      <SectionLabel>THEY SAY THEY'VE PAID</SectionLabel>
      <Card>
        {props.claims.map((cl, i) => (
          <View
            key={cl.id}
            style={[
              styles.claim,
              i > 0 && {
                borderTopWidth: StyleSheet.hairlineWidth,
                borderTopColor: c.border,
              },
            ]}
          >
            <View style={{ flex: 1, gap: 2 }}>
              <Text
                style={{ color: c.foreground, fontSize: 16, fontWeight: "600" }}
              >
                {formatAmount(cl.amount)}
                {cl.payerName ? ` from ${cl.payerName}` : ""}
              </Text>
              <Text style={{ color: c.muted, fontSize: 13 }}>
                {[
                  day(cl.createdAt),
                  cl.reference ? `Ref ${cl.reference}` : null,
                  cl.note,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </Text>
            </View>
            <NativeButton
              variant="glass"
              size="small"
              color={c.foreground}
              label="Dismiss"
              disabled={answer.isPending}
              onPress={() => answer.mutate({ id: cl.id, answer: "dismiss" })}
            />
            <NativeButton
              size="small"
              label="Confirm"
              disabled={answer.isPending}
              onPress={() => answer.mutate({ id: cl.id, answer: "confirm" })}
            />
          </View>
        ))}
      </Card>
      <Text style={[styles.intro, { color: c.muted }]}>
        Confirm only once the money has reached you: it's then recorded as
        received.
      </Text>
    </>
  );
}
