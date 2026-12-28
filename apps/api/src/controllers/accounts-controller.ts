import { accountService } from "$/lib/services/account-service";
import { reconcile } from "$/lib/services/reconcile-service";
import { transferService } from "$/lib/services/transfer-service";
import { ok } from "$/lib/utils";
import { IdParams } from "$/lib/validations/_common";
import {
  CreateAccountSchema,
  CreateTransferSchema,
  ListTransfersQuerySchema,
  UpdateAccountSchema,
} from "$/lib/validations/account-validations";
import { protectedUser } from "$/pre-processor";
import Elysia from "elysia";

const accountsController = new Elysia({
  name: "accounts_controller",
  prefix: "/accounts",
})
  .use(protectedUser)
  .get("/", async ({ user }) => ok(await accountService.overview(user.id)))
  .get("/reconcile", async ({ user }) => ok(await reconcile(user.id)))
  .get(
    "/:id",
    async ({ user, params }) =>
      ok(await accountService.balance(user.id, params.id)),
    {
      params: IdParams,
    },
  )
  .post(
    "/",
    async ({ user, body }) => {
      const account = await accountService.create(user.id, body);
      return ok(account, `${account.name} added`);
    },
    { body: CreateAccountSchema },
  )
  .patch(
    "/:id",
    async ({ user, params, body }) =>
      ok(null, await accountService.update(user.id, params.id, body)),
    {
      params: IdParams,
      body: UpdateAccountSchema,
    },
  )
  .post(
    "/:id/default",
    async ({ user, params }) => {
      const account = await accountService.makeDefault(user.id, params.id);
      return ok(null, `${account.name} is now your default account`);
    },
    { params: IdParams },
  )
  .delete(
    "/:id",
    async ({ user, params }) => {
      const account = await accountService.remove(user.id, params.id);
      return ok(null, `${account.name} deleted`);
    },
    { params: IdParams },
  );

const transfersController = new Elysia({
  name: "transfers_controller",
  prefix: "/transfers",
})
  .use(protectedUser)
  .get(
    "/",
    async ({ user, query }) => ok(await transferService.list(user.id, query)),
    {
      query: ListTransfersQuerySchema,
    },
  )
  .post(
    "/",
    async ({ user, agent, body }) => {
      const { id, message } = await transferService.create(
        user.id,
        body,
        agent?.id,
      );
      return ok({ id }, message);
    },
    { body: CreateTransferSchema },
  )
  .delete(
    "/:id",
    async ({ user, params }) => {
      await transferService.remove(user.id, params.id);
      return ok(null, "Transfer deleted");
    },
    { params: IdParams },
  );

export const accountControllers = new Elysia({ name: "account_controllers" })
  .use(accountsController)
  .use(transfersController);
