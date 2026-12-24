import { create } from "zustand";
import { persist } from "zustand/middleware";

import type { Transfer, TransferInput } from "@/hooks/use-accounts";
import type { SettlementInput, Split, SplitInput } from "@/hooks/use-splits";
import type { Txn, TxnInput } from "@/hooks/use-transactions";

import { idbStorage } from "./idb";

export type SyncMark = { _sync?: "pending" };

export type OpData =
  | { kind: "txn.create"; tempId: number; body: TxnInput; files?: File[] }
  | {
      kind: "txn.update";
      id: number;
      body: TxnInput;
      prev: Txn;
      files?: File[];
    }
  | { kind: "txn.delete"; id: number; prev: Txn | null }
  | { kind: "txn.files"; id: number; files: File[] }
  | { kind: "transfer.create"; tempId: number; body: TransferInput }
  | { kind: "transfer.delete"; id: number; prev: Transfer | null }
  | { kind: "split.create"; tempId: number; body: SplitInput }
  | { kind: "split.update"; id: number; body: SplitInput; prev: Split | null }
  | { kind: "split.delete"; id: number; prev: Split | null }
  | {
      kind: "settlement.create";
      tempId: number;
      body: SettlementInput;
      files?: File[];
    }
  | { kind: "settlement.files"; id: number; files: File[] }
  | { kind: "settlement.delete"; id: number };

export type Op = OpData & {
  opId: string;
  at: string;
  label: string;
  status: "pending" | "failed";
  error?: string;
  force?: boolean;
};

interface OutboxState {
  ops: Op[];
  idMap: Record<string, number>;
  confirmed: Record<string, string>;
  ownerId: number | null;
  lastSyncedAt: number | null;
  online: boolean;
  syncing: boolean;
  inFlight: string | null;
  hydrated: boolean;
  set: (patch: Partial<OutboxState>) => void;
  update: (fn: (ops: Op[]) => Op[]) => void;
}

export const useOutbox = create<OutboxState>()(
  persist(
    (set) => ({
      ops: [],
      idMap: {},
      confirmed: {},
      ownerId: null,
      lastSyncedAt: null,
      online: typeof navigator === "undefined" ? true : navigator.onLine,
      syncing: false,
      inFlight: null,
      hydrated: false,
      set: (patch) => set(patch),
      update: (fn) => set((s) => ({ ops: fn(s.ops) })),
    }),
    {
      name: "outbox",
      storage: idbStorage(),
      partialize: (s) =>
        ({
          ops: s.ops,
          idMap: s.idMap,
          confirmed: s.confirmed,
          ownerId: s.ownerId,
          lastSyncedAt: s.lastSyncedAt,
        }) as OutboxState,
      onRehydrateStorage: () => () => useOutbox.setState({ hydrated: true }),
    },
  ),
);

export function realId(id: number): number | null {
  if (id > 0) return id;
  return useOutbox.getState().idMap[id] ?? null;
}

export const newTempId = () => -(Math.floor(Math.random() * 2 ** 30) + 1);

export const opTargetId = (op: Op): number | null =>
  "tempId" in op ? op.tempId : "id" in op ? op.id : null;
