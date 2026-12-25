import { paidText } from "$/lib/utils/settle-order";
import { useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { Alert, Pressable } from "react-native";

import { usePageScroll } from "@/components/page-title";
import { paymentStatusText } from "@/components/split/note";
import { ListRow } from "@/components/ui";
import { imageSource } from "@/lib/attachments";
import { formatAmount, formatDay } from "@/lib/format";
import { useDeleteLink, usePersonClaims, usePersonLinks } from "@/lib/links";
import { useOutbox } from "@/lib/outbox";
import { IOS } from "@/lib/platform";
import { useMe } from "@/lib/queries";
import {
  type Activity,
  chatKeyFor,
  useDeletePerson,
  usePeople,
  usePerson,
} from "@/lib/split";
import { useColors } from "@/lib/theme";
import { useToolbarIcon } from "@/lib/toolbar-icons";

export function usePersonScreen() {
  const page = usePageScroll();
  const c = useColors();
  const tb_ellipsis = useToolbarIcon("ellipsis");
  const tb_share = useToolbarIcon("square.and.arrow.up");
  const id = Number(useLocalSearchParams<{ id: string }>().id);
  const q = usePerson(id);
  const listed = usePeople().data?.find((p) => p.id === id);
  const me = useMe();
  const qc = useQueryClient();
  const remove = useDeletePerson();
  const links = usePersonLinks();
  const claims = usePersonClaims(id);
  const delLink = useDeleteLink("person");
  const pending = useOutbox((s) => s.ops).filter(
    (o) =>
      (o.kind === "settlement.create" && o.body.personId === id) ||
      (o.kind === "split.create" &&
        (o.body.paidByPersonId === id ||
          o.body.participants.some((p) => p.personId === id))),
  );

  const person = q.data?.person ?? listed;
  const net = listed?.balance.net ?? q.data?.balance.net ?? 0;
  const settled = Math.abs(net) < 1;
  const key = person ? chatKeyFor(person) : null;

  const confirmRemove = () => {
    if (!person) return;
    Alert.alert(
      `Remove ${person.name}?`,
      "Only people with no bills or payments can be removed.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Remove",
          style: "destructive",
          onPress: () => remove.mutate(id, { onSuccess: () => router.back() }),
        },
      ],
    );
  };

  const row = (a: Activity, i: number) => {
    const effect = a.effect;
    const value =
      Math.abs(effect) < 1
        ? { text: "—", color: c.muted }
        : {
            text: `${effect > 0 ? "+" : "−"}${formatAmount(Math.abs(effect))}`,
            color: effect > 0 ? c.income : c.expense,
          };
    if (a.kind === "settlement") {
      const s = a.settlement;
      const shot = s.attachments?.[0];
      return (
        <ListRow
          key={a.key}
          first={i === 0}
          symbol={
            s.direction === "received"
              ? "arrow.down.circle.fill"
              : "arrow.up.circle.fill"
          }
          title={
            s.direction === "received"
              ? `They paid ${formatAmount(s.amount)}`
              : `You paid ${formatAmount(s.amount)}`
          }
          subtitle={[
            paymentStatusText(
              s.status,
              s.recordedBy === "them" ? "you" : "them",
            ),
            formatDay(a.date),
            s.recordedBy === "them" ? "Recorded by them" : null,
            s.note,
          ]
            .filter(Boolean)
            .join(" · ")}
          value={value}
          marks={shot ? ["paperclip"] : undefined}
          right={
            shot && IOS ? (
              <Pressable
                accessibilityRole="imagebutton"
                accessibilityLabel="Open payment screenshot"
                hitSlop={6}
                onPress={() =>
                  router.push({
                    pathname: "/attachments",
                    params: { photo: JSON.stringify(shot) },
                  })
                }
              >
                <Image
                  source={imageSource(shot)}
                  style={{ width: 36, height: 36, borderRadius: 6 }}
                  contentFit="cover"
                />
              </Pressable>
            ) : null
          }
          onPress={() =>
            router.push({
              pathname: "/payment",
              params: { personId: String(id), key: a.key },
            })
          }
        />
      );
    }
    const paid = paidText(a.left, formatAmount);
    const symbol =
      a.left !== null && a.left < 1 ? "checkmark.circle.fill" : null;
    if (a.kind === "theirSplit") {
      const s = a.theirSplit;
      return (
        <ListRow
          key={a.key}
          first={i === 0}
          symbol={symbol ?? "person.2.fill"}
          title={s.description}
          subtitle={[
            paid,
            s.dispute === "open" ? "Disputed" : null,
            s.agreement === "awaiting" ? "Not agreed yet" : null,
            formatDay(a.date),
            formatAmount(s.total),
            "added by them",
          ]
            .filter(Boolean)
            .join(" · ")}
          value={value}
        />
      );
    }
    const s = a.split;
    return (
      <ListRow
        key={a.key}
        first={i === 0}
        symbol={symbol ?? "receipt.fill"}
        title={s.description}
        subtitle={[
          paid,
          s.disputes.length ? "Disputed" : null,
          s.awaiting?.length ? "Not agreed yet" : null,
          formatDay(a.date),
          formatAmount(s.total),
          s.paidBy ? `${s.paidBy.name} paid` : "You paid",
        ]
          .filter(Boolean)
          .join(" · ")}
        value={value}
        zoomHref={`/bill?id=${s.id}`}
      />
    );
  };
  return {
    page,
    c,
    tb_ellipsis,
    tb_share,
    id,
    q,
    me,
    qc,
    links,
    claims,
    delLink,
    pending,
    person,
    net,
    settled,
    key,
    confirmRemove,
    row,
  };
}
