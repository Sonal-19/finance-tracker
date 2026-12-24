export type TxnBody = {
  type: "credit" | "debit";
  amount: number;
  categoryId: number;
  accountId?: number;
  bookId?: number;
  eventId?: number | null;
  date: string;
  note?: string | null;
};

export type SplitBody = {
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
      base?: string;
    }
  | { kind: "txn.delete"; id: number }
  | { kind: "split.create"; tempId: number; body: SplitBody }
  | { kind: "settlement.create"; tempId: number; body: SettlementBody }
  | {
      kind: "attach.add";
      txnId: number;
      settlement?: true;
      owner?: "split" | "recurring";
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
      kind: "chat.file";
      tempId: number;
      key: string;
      uri: string;
      name: string;
      type: string;
      replyToId?: number;
    };

export type Op = OpData & {
  opId: string;
  at: string;
  label: string;
  status: "pending" | "failed";
  error?: string;
  force?: boolean;
};

export type State = {
  ops: Op[];
  idMap: Record<string, number>;
  online: boolean;
  syncing: boolean;
  hydrated: boolean;
};
