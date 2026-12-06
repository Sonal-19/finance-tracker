import Elysia from "elysia";
import { IS_PROD } from "$/env";
import { personShareService } from "$/lib/services/person-share-service";
import { clientIp } from "$/lib/services/rate-limit-service";
import { ok } from "$/lib/utils";
import { IdParams } from "$/lib/validations/_common";
import {
  CreatePersonShareSchema,
  ListPersonSharesQuerySchema,
  PersonShareSchema,
  SettlementClaimSchema,
} from "$/lib/validations/person-share-validations";
import { TokenParams, UnlockSchema } from "$/lib/validations/share-validations";
import { authProcessor, protectedUser } from "$/pre-processor";

const UNLOCK_DAYS = 30;

/** The owner's side: public links for people they split with (`/p/<token>`). */
export const personSharesController = new Elysia({
  name: "person_shares_controller",
  prefix: "/person-shares",
})
  .use(protectedUser)
  .get(
    "/",
    async ({ user, query }) =>
      ok(await personShareService.list(user.id, query.personId)),
    { query: ListPersonSharesQuerySchema },
  )
  .post(
    "/",
    async ({ user, body }) =>
      ok(await personShareService.create(user.id, body), "Link created"),
    { body: CreatePersonShareSchema },
  )
  .patch(
    "/:id",
    async ({ user, params, body }) =>
      ok(
        await personShareService.update(user.id, params.id, body),
        "Link updated",
      ),
    { params: IdParams, body: PersonShareSchema },
  )
  .delete(
    "/:id",
    async ({ user, params }) => {
      await personShareService.remove(user.id, params.id);
      return ok(null, "Link deleted. It no longer opens for anyone.");
    },
    { params: IdParams },
  )
  .get(
    "/claims",
    async ({ user, query }) =>
      ok(await personShareService.claims(user.id, query.personId)),
    { query: ListPersonSharesQuerySchema },
  )
  /** Records the reported payment as money received from that person. */
  .post(
    "/claims/:id/confirm",
    async ({ user, params }) =>
      ok(null, await personShareService.confirmClaim(user.id, params.id)),
    { params: IdParams },
  )
  .post(
    "/claims/:id/dismiss",
    async ({ user, params }) => {
      await personShareService.dismissClaim(user.id, params.id);
      return ok(null, "Dismissed. Nothing was recorded.");
    },
    { params: IdParams },
  );

/** What the person holding their link sees. No login: the token is the
 * key, plus the link's password (kept as an httpOnly cookie once entered). */
export const publicPersonSharesController = new Elysia({
  name: "public_person_shares_controller",
  prefix: "/public/person-shares",
})
  .use(authProcessor)
  .derive(({ request, server, cookie }) => ({
    ip: clientIp(request, server),
    cookies: (name: string) => cookie[name]?.value,
  }))
  .get(
    "/:token",
    async ({ params, ip, cookies, auth }) =>
      ok(
        await personShareService.view(params.token, ip, cookies, auth.user?.id),
      ),
    { params: TokenParams },
  )
  .post(
    "/:token/unlock",
    async ({ params, ip, body, cookie }) => {
      const { name, value } = await personShareService.unlock(
        params.token,
        ip,
        body.password,
      );
      cookie[name]?.set({
        value,
        path: "/api/public/person-shares",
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
        await personShareService.reportPayment(params.token, ip, cookies, body),
      ),
    { params: TokenParams, body: SettlementClaimSchema },
  )
  .get(
    "/:token/export.csv",
    async ({ params, ip, cookies, set }) => {
      const csv = await personShareService.csv(params.token, ip, cookies);
      set.headers["Content-Type"] = "text/csv; charset=utf-8";
      set.headers["Content-Disposition"] =
        `attachment; filename="${csv.fileName}"`;
      return csv.body;
    },
    { params: TokenParams },
  );
