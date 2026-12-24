import { formatAmount } from "$/lib/utils/money";
import type { SplitDecision } from "$/lib/validations/split-validations";

import { postToSplitRooms } from "./chat/cards";
import { deliver } from "./reminder-delivery";
import { splitDisputeService } from "./split-dispute-service";
import { splitTaggingService } from "./split-tagging-service";

export async function decideSharedSplit(
  user: { id: number; name: string },
  splitId: number,
  body: SplitDecision,
) {
  const { agreed, split, message } = await splitTaggingService.decide(
    user.id,
    splitId,
    body,
  );
  if (agreed) {
    await splitDisputeService.closeQuietly(user.id, split.id);
    const share = formatAmount(split.myShare);
    void postToSplitRooms(
      split.userId,
      user.id,
      split,
      `${user.name} agreed to “${split.description}” · share ${share}`,
    ).catch((e) => console.error("[Chat] agreement", e));
    void deliver({
      userId: split.userId,
      kind: "shared",
      title: `${user.name} agreed to "${split.description}"`,
      body: `Their share of ${share} now counts in your balance.`,
      url: split.groupId ? `/chat/g${split.groupId}` : `/chat/u${user.id}`,
      dedupeKey: `split-agreed:${split.id}:${user.id}:${Date.now()}`,
      silent: true,
    }).catch((e) => console.error("[Agreement] notify", e));
  }
  return message;
}
