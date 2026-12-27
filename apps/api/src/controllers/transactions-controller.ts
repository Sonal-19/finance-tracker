import { importService } from "$/lib/services/transaction-import";
import { transactionService } from "$/lib/services/transaction-service";
import { ok } from "$/lib/utils";
import { IdParams } from "$/lib/validations/_common";
import { ImportSchema } from "$/lib/validations/import-validations";
import {
  CreateTxnSchema,
  ListTxnQuerySchema,
  TxnFilterQuerySchema,
  TxnSummaryQuerySchema,
  UpdateTxnSchema,
} from "$/lib/validations/transaction-validations";
import { protectedUser } from "$/pre-processor";
import Elysia from "elysia";

export const transactionsController = new Elysia({
  name: "transactions_controller",
  prefix: "/transactions",
})
  .use(protectedUser)
  .get(
    "/",
    async ({ user, query }) =>
      ok(await transactionService.list(user.id, query)),
    {
      query: ListTxnQuerySchema,
    },
  )
  .get(
    "/summary",
    async ({ user, query }) =>
      ok(await transactionService.summary(user.id, query)),
    {
      query: TxnSummaryQuerySchema,
    },
  )
  .get(
    "/export.csv",
    async ({ user, query, set }) => {
      set.headers["Content-Type"] = "text/csv; charset=utf-8";
      set.headers["Content-Disposition"] =
        `attachment; filename="transactions-${new Date().toISOString().slice(0, 10)}.csv"`;
      return transactionService.csv(user.id, query);
    },
    { query: TxnFilterQuerySchema },
  )
  .get(
    "/:id",
    async ({ user, params }) =>
      ok(await transactionService.mustGet(user.id, params.id)),
    {
      params: IdParams,
    },
  )
  .post(
    "/",
    async ({ user, agent, body }) =>
      ok(
        await transactionService.create(user.id, body, agent?.id),
        "Transaction added",
      ),
    {
      body: CreateTxnSchema,
    },
  )
  .post(
    "/import/preview",
    async ({ user, body }) => ok(await importService.preview(user.id, body)),
    { body: ImportSchema },
  )
  .post(
    "/import",
    async ({ user, agent, body }) =>
      ok(await importService.commit(user.id, body, agent?.id), "Imported"),
    { body: ImportSchema },
  )
  .patch(
    "/:id",
    async ({ user, params, body }) => {
      const { txn, message } = await transactionService.update(
        user.id,
        params.id,
        body,
      );
      return ok(txn, message);
    },
    { params: IdParams, body: UpdateTxnSchema },
  )
  .delete(
    "/:id",
    async ({ user, params }) =>
      ok(
        await transactionService.remove(user.id, params.id),
        "Transaction deleted",
      ),
    { params: IdParams },
  );
