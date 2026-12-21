import { toast } from "sonner";

import type { Txn } from "@/hooks/use-transactions";
import { api, ApiError, call, callMsg } from "@/lib/api";

import { type Op, type OpData, realId, useOutbox } from "./outbox";
import { queueSaveTxn, replaceOp, txnInputOf, uuid } from "./queue";
import { outbox, scheduleFlush } from "./sync";

/* ============================== sending ============================== */

/** Thrown when an op's target was made offline and its create hasn't synced. */
export class Blocked extends Error {}

function target(id: number) {
  const real = realId(id);
  if (real === null)
    throw new Blocked("Waiting for the entry it changes to be saved first");
  return real;
}

/** Conflict check for an edit: the version it started from is the newer of
 * the row it was made on and this device's own last confirmed write (a
 * second edit made before the first one's refetch landed is still ours). */
function editMeta(op: Op, entity: "txn" | "split", id: number, seen?: string) {
  const own = outbox().confirmed[`${entity}:${id}`];
  const base =
    own && (!seen || new Date(own).getTime() > new Date(seen).getTime())
      ? own
      : seen;
  return op.force || !base ? {} : { baseUpdatedAt: base, editedAt: op.at };
}

/** Remembers the version the server gave a write this device made. */
function rememberVersion(
  entity: "txn" | "split",
  id: number,
  updatedAt: unknown,
) {
  if (!updatedAt) return;
  useOutbox.setState((s) => ({
    confirmed: { ...s.confirmed, [`${entity}:${id}`]: String(updatedAt) },
  }));
}

/** Sends one op. Returns follow-up ops to run next (e.g. file uploads). */
export async function send(op: Op): Promise<OpData | null> {
  switch (op.kind) {
    case "txn.create": {
      const { data } = await callMsg(
        api.transactions.post({ ...op.body, clientId: op.opId }),
      );
      mapId(op.tempId, data!.id);
      rememberVersion("txn", data!.id, data!.updatedAt);
      return op.files?.length
        ? { kind: "txn.files", id: data!.id, files: op.files }
        : null;
    }
    case "txn.update": {
      const id = target(op.id);
      const { data } = await callMsg(
        api.transactions({ id }).patch({
          ...op.body,
          ...editMeta(op, "txn", id, String(op.prev.updatedAt)),
        }),
      );
      rememberVersion("txn", id, data?.updatedAt);
      if (data?.replaced) conflictReplaced(op, data.replaced as Txn);
      return op.files?.length
        ? { kind: "txn.files", id, files: op.files }
        : null;
    }
    case "txn.delete":
      await ignore404(() =>
        call(api.transactions({ id: target(op.id) }).delete()),
      );
      return null;
    case "txn.files":
    case "settlement.files": {
      const id = target(op.id);
      const left = [...op.files];
      while (left.length) {
        try {
          await call(
            api.attachments.post(
              op.kind === "txn.files"
                ? { transactionId: id, file: left[0]! }
                : { settlementId: id, file: left[0]! },
            ),
          );
        } catch (e) {
          if (e instanceof ApiError && e.isNetwork) {
            replaceOp(op.opId, { files: left } as Partial<Op>);
            throw e;
          }
          toast.error(`${left[0]!.name}: ${(e as Error).message}`);
        }
        left.shift();
      }
      return null;
    }
    case "transfer.create": {
      const data = await call(
        api.transfers.post({ ...op.body, clientId: op.opId }),
      );
      if (data?.id) mapId(op.tempId, data.id);
      return null;
    }
    case "transfer.delete":
      await ignore404(() =>
        call(api.transfers({ id: target(op.id) }).delete()),
      );
      return null;
    case "split.create": {
      const { fromTransactionId, ...body } = op.body;
      const data = await call(
        api.splits.post({
          ...body,
          ...(fromTransactionId && {
            fromTransactionId: target(fromTransactionId),
          }),
          clientId: op.opId,
        }),
      );
      if (data?.id) {
        mapId(op.tempId, data.id);
        rememberVersion("split", data.id, data.updatedAt);
      }
      return null;
    }
    case "split.update": {
      const id = target(op.id);
      const { fromTransactionId: _f, ...body } = op.body;
      const data = await call(
        api.splits({ id }).put({
          ...body,
          ...editMeta(
            op,
            "split",
            id,
            op.prev ? String(op.prev.updatedAt) : undefined,
          ),
        }),
      );
      rememberVersion("split", id, data?.updatedAt);
      if (data?.replaced)
        toast.info("Your edit replaced a change made on another device", {
          description: op.label,
        });
      return null;
    }
    case "split.delete":
      await ignore404(() => call(api.splits({ id: target(op.id) }).delete()));
      return null;
    case "settlement.create": {
      const data = await call(
        api.settlements.post({ ...op.body, clientId: op.opId }),
      );
      if (data?.id) mapId(op.tempId, data.id);
      return data?.id && op.files?.length
        ? { kind: "settlement.files", id: data.id, files: op.files }
        : null;
    }
    case "settlement.delete":
      await ignore404(() =>
        call(api.settlements({ id: target(op.id) }).delete()),
      );
      return null;
  }
}

function mapId(tempId: number, id: number) {
  useOutbox.setState((s) => ({ idMap: { ...s.idMap, [tempId]: id } }));
}

/** Already gone on the server is what a delete wanted anyway. */
async function ignore404(fn: () => Promise<unknown>) {
  try {
    await fn();
  } catch (e) {
    if (!(e instanceof ApiError && e.status === 404)) throw e;
  }
}

/** This edit won (it was made later), but say what it replaced. */
function conflictReplaced(
  op: Extract<Op, { kind: "txn.update" }>,
  theirs: Txn,
) {
  toast.info("Your edit replaced a newer change from another device", {
    description: op.label,
    duration: 12_000,
    action: {
      label: "Restore theirs",
      onClick: () => {
        const restore = queueSaveTxn({ ...txnInputOf(theirs), id: theirs.id });
        outbox().update((ops) =>
          ops.map((o) =>
            o.kind === "txn.update" && o.id === restore.id
              ? { ...o, force: true }
              : o,
          ),
        );
      },
    },
  });
}

/** A newer change from elsewhere was kept; offer to apply this one anyway. */
export function conflictStale(op: Op) {
  toast.warning("Kept a newer change made on another device", {
    description: op.label,
    duration: 12_000,
    action: {
      label: "Use mine",
      onClick: () => {
        outbox().update((ops) => [
          ...ops,
          {
            ...op,
            opId: uuid(),
            force: true,
            status: "pending",
            error: undefined,
          },
        ]);
        scheduleFlush(0);
      },
    },
  });
}
