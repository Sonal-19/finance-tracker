import { accountService } from "$/lib/services/account-service";
import { reportService } from "$/lib/services/report-service";
import { ok } from "$/lib/utils";
import {
  CalendarQuerySchema,
  ReportSummaryQuerySchema,
} from "$/lib/validations/report-validations";
import { protectedUser } from "$/pre-processor";
import Elysia from "elysia";

export const reportsController = new Elysia({
  name: "reports_controller",
  prefix: "/reports",
})
  .use(protectedUser)
  .get(
    "/summary",
    async ({ user, query }) => ok(await reportService.summary(user.id, query)),
    {
      query: ReportSummaryQuerySchema,
    },
  )
  .get(
    "/calendar",
    async ({ user, query }) => ok(await reportService.calendar(user.id, query)),
    {
      query: CalendarQuerySchema,
    },
  )
  .get(
    "/biggest",
    async ({ user, query }) => ok(await reportService.biggest(user.id, query)),
    {
      query: CalendarQuerySchema,
    },
  )
  .get("/balance", async ({ user }) =>
    ok({ balance: await accountService.totalBalance(user.id) }),
  );
