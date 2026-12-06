import Elysia from "elysia";
import { IS_PROD } from "$/env";
import { clientIp } from "$/lib/services/rate-limit-service";
import { shareService } from "$/lib/services/share-service";
import { ok } from "$/lib/utils";
import { IdParams } from "$/lib/validations/_common";
import {
  ConfirmClaimSchema,
  CreateShareSchema,
  ListSharesQuerySchema,
  PaymentClaimSchema,
  ShareCsvQuerySchema,
  ShareSchema,
  TokenIdParams,
  TokenParams,
  UnlockSchema,
} from "$/lib/validations/share-validations";
import { authProcessor, protectedUser } from "$/pre-processor";

const UNLOCK_DAYS = 30;

/** The owner's side: public links to a book (`/s/<token>` on the web). */
export const sharesController = new Elysia({
  name: "shares_controller",
  prefix: "/shares",
})
  .use(protectedUser)
  .get(
    "/",
    async ({ user, query }) =>
      ok(await shareService.list(user.id, query.bookId)),
    { query: ListSharesQuerySchema },
  )
  .post(
    "/",
    async ({ user, body }) =>
      ok(await shareService.create(user.id, body), "Link created"),
    { body: CreateShareSchema },
  )
  .patch(
    "/:id",
    async ({ user, params, body }) =>
      ok(await shareService.update(user.id, params.id, body), "Link updated"),
    { params: IdParams, body: ShareSchema },
  )
  .delete(
    "/:id",
    async ({ user, params }) => {
      await shareService.remove(user.id, params.id);
      return ok(null, "Link deleted. It no longer opens for anyone.");
    },
    { params: IdParams },
  )
  // "I've paid" reports from the public page. Nothing is booked until the
  // owner confirms one here.
  .get(
    "/claims",
    async ({ user, query }) =>
      ok(await shareService.claims(user.id, query.bookId)),
    { query: ListSharesQuerySchema },
  )
  .post(
    "/claims/:id/confirm",
    async ({ user, params, body }) =>
      ok(
        null,
        await shareService.confirmClaim(user.id, params.id, body.accountId),
      ),
    { params: IdParams, body: ConfirmClaimSchema },
  )
  .post(
    "/claims/:id/dismiss",
    async ({ user, params }) => {
      await shareService.dismissClaim(user.id, params.id);
      return ok(null, "Dismissed. Nothing was recorded.");
    },
    { params: IdParams },
  );

/** What anyone holding a link sees. No login: the token is the key, plus
 * the link's password (kept as an httpOnly cookie once entered). */
export const publicSharesController = new Elysia({
  name: "public_shares_controller",
  prefix: "/public/shares",
})
  .use(authProcessor)
  .derive(({ request, server, cookie }) => ({
    ip: clientIp(request, server),
    cookies: (name: string) => cookie[name]?.value,
  }))
  .get(
    "/:token",
    async ({ params, ip, cookies, auth }) =>
      ok(await shareService.view(params.token, ip, cookies, auth.user?.id)),
    { params: TokenParams },
  )
  .post(
    "/:token/unlock",
    async ({ params, ip, body, cookie }) => {
      const { name, value } = await shareService.unlock(
        params.token,
        ip,
        body.password,
      );
      cookie[name]?.set({
        value,
        path: "/api/public/shares",
        secure: IS_PROD,
        httpOnly: true,
        sameSite: "lax",
        maxAge: UNLOCK_DAYS * 24 * 60 * 60,
      });
      return ok(null, "Unlocked");
    },
    { params: TokenParams, body: UnlockSchema },
  )
  .post(
    "/:token/claims",
    async ({ params, ip, cookies, body }) =>
      ok(
        null,
        await shareService.reportPayment(params.token, ip, cookies, body),
      ),
    { params: TokenParams, body: PaymentClaimSchema },
  )
  .get(
    "/:token/export.csv",
    async ({ params, query, ip, cookies, set }) => {
      const csv = await shareService.csv(
        params.token,
        ip,
        cookies,
        query.categories,
      );
      set.headers["Content-Type"] = "text/csv; charset=utf-8";
      set.headers["Content-Disposition"] =
        `attachment; filename="${csv.fileName}"`;
      return csv.body;
    },
    { params: TokenParams, query: ShareCsvQuerySchema },
  )
  .get(
    "/:token/attachments/:id/file",
    async ({ params, ip, cookies }) =>
      shareService.file(params.token, ip, cookies, params.id),
    { params: TokenIdParams },
  );
