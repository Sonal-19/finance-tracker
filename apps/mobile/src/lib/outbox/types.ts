/* The outbox's queued operations (`lib/outbox.ts`). */

export type TxnBody = {
  type: "credit" | "debit";
  amount: number;
  categoryId: number;
  accountId?: number;
  bookId?: number;
  /** Event to tag it to; null removes the tag on an edit. */
  eventId?: number | null;
  date: string;
  note?: string | null;
};

export type SplitBody = {
  /** Turn this transaction into the split (temp id until it's sent); its
   * files move to the split's "your share" row. */
  fromTransactionId?: number;
  description: string;
  total: number;
  date: string;
  groupId?: number | null;
  paidByPersonId?: number | null;
  method: "equal" | "exact" | "percent" | "shares";
  participants: { personId: number | null; value?: number }[];
  categoryId?: number | null;
  ownShare?: "recorded" | "skipped";
  note?: string | null;
};

export type SettlementBody = {
  personId: number;
  groupId?: number | null;
  direction: "received" | "paid";
  amount: number;
  date?: string;
  note?: string | null;
};

export type OpData =
  | { kind: "txn.create"; tempId: number; body: TxnBody }
  | {
      kind: "txn.update";
      id: number;
      body: TxnBody;
      /** The `updatedAt` of the row the edit was made on. */
      base?: string;
    }
  | { kind: "txn.delete"; id: number }
  | { kind: "split.create"; tempId: number; body: SplitBody }
  | { kind: "settlement.create"; tempId: number; body: SettlementBody }
  | {
      kind: "attach.add";
      /** The transaction (temp id until its create has gone out), or the
       * settlement when `settlement` is set (its payment screenshot). */
      txnId: number;
      settlement?: true;
      /** Set when the file is a bill's (`txnId` is the split, temp id until
       * its create has gone out) or a recurring rule's. */
      owner?: "split" | "recurring";
      /** A local file (the scanned receipt under Documents/receipts). */
      uri: string;
      name: string;
      type: string;
    }
  | {
      kind: "chat.send";
      tempId: number;
      key: string;
      body: string;
      replyToId?: number;
    }
  | {
      /** A photo or PDF sent in a chat (its own message). */
      kind: "chat.file";
      tempId: number;
      key: string;
      /** A local file under Documents/receipts. */
      uri: string;
      name: string;
      type: string;
      replyToId?: number;
    };

export type Op = OpData & {
  opId: string;
  /** When the user made it (sent as `editedAt` on edits). */
  at: string;
  label: string;
  status: "pending" | "failed";
  error?: string;
  /** Resend an edit without the conflict check ("Use mine"). */
  force?: boolean;
};

export type State = {
  ops: Op[];
  /** Temporary (negative) id → the id the server gave it. */
  idMap: Record<string, number>;
  online: boolean;
  syncing: boolean;
  hydrated: boolean;
};
