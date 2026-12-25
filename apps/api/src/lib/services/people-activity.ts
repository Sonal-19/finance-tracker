import { amountOf } from "$/lib/utils/money";

import type { AttachmentInfo } from "./attachment-service";
import {
  theirSettlementsQuery,
  theirSharesQuery,
  theirSplitsQuery,
  themQuery,
} from "./people-queries";

export async function counterpartActivity(
  userId: number,
  otherId: number,
  left: Map<number, number>,
) {
  const [them] = await themQuery.execute({ userId, otherId });
  if (!them) return [];
  const args = { userId, otherId, personId: them.id };
  const [splits, shares, settlements] = await Promise.all([
    theirSplitsQuery.execute(args),
    theirSharesQuery.execute(args),
    theirSettlementsQuery.execute(args),
  ]);
  const shareOf = (splitId: number, personId: number | null) =>
    shares.find((x) => x.splitId === splitId && x.personId === personId)
      ?.amount ?? 0;
  return [
    ...splits.map(({ split: sp, group, payerName, choice, dispute }) => {
      const myShare = shareOf(sp.id, them.id);
      const theirShare = shareOf(sp.id, null);
      const effect =
        sp.paidByPersonId === null
          ? -myShare
          : sp.paidByPersonId === them.id
            ? theirShare
            : 0;
      return {
        kind: "theirSplit" as const,
        key: `t${sp.id}`,
        date: sp.date,
        effect: amountOf(effect),
        left: left.get(sp.id) ?? null,
        theirSplit: {
          id: sp.id,
          description: sp.description,
          total: amountOf(sp.total),
          myShare: amountOf(myShare),
          agreement:
            choice === "awaiting"
              ? ("awaiting" as const)
              : ("counted" as const),
          dispute,
          group: group?.name ?? null,
          paidBy:
            sp.paidByPersonId === null
              ? them.ownerName
              : sp.paidByPersonId === them.id
                ? null
                : (payerName ?? "Someone"),
        },
      };
    }),
    ...settlements.map((st) => ({
      kind: "settlement" as const,
      key: `q${st.id}`,
      date: st.date,
      effect:
        st.status !== "confirmed"
          ? 0
          : st.direction === "received"
            ? amountOf(st.amount)
            : -amountOf(st.amount),
      settlement: {
        ...st,
        direction: (st.direction === "received" ? "paid" : "received") as
          "paid" | "received",
        amount: amountOf(st.amount),
        recordedBy: "them" as "me" | "them",
        attachments: [] as AttachmentInfo[],
      },
    })),
  ];
}
