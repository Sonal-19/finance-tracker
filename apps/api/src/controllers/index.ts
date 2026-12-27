import Elysia from "elysia";

import { accountControllers } from "./accounts-controller";
import { adminController } from "./admin-controller";
import { agentController, agentsController } from "./agent-controller";
import { attachmentsController } from "./attachments-controller";
import { authController } from "./auth-controller";
import { booksController } from "./books-controller";
import { budgetsController } from "./budgets-controller";
import { categoriesController } from "./categories-controller";
import { chatController } from "./chat-controller";
import { eventsController } from "./events-controller";
import { fxController } from "./fx-controller";
import { goalsController } from "./goals-controller";
import { passkeysController } from "./passkeys-controller";
import { peopleController } from "./people-controller";
import {
  personSharesController,
  publicPersonSharesController,
} from "./person-shares-controller";
import { profileController } from "./profile-controller";
import { pushController } from "./push-controller";
import { receiptsController } from "./receipts-controller";
import { recurringController } from "./recurring-controller";
import {
  notificationsController,
  remindersController,
} from "./reminders-controller";
import { reportsController } from "./reports-controller";
import { settlementsController } from "./settlements-controller";
import { publicSharesController, sharesController } from "./shares-controller";
import { socialController } from "./social-controller";
import { splitGroupsController } from "./split-groups-controller";
import { splitsController } from "./splits-controller";
import { systemConfigController } from "./system-config-controller";
import { transactionsController } from "./transactions-controller";
import { usersController } from "./users-controller";

// Grouped so protectedUser's scoped hooks never leak onto the public auth routes.
const userControllers = new Elysia({ name: "user_controllers" })
  .use(profileController)
  .use(passkeysController)
  .use(socialController)
  .use(categoriesController)
  .use(transactionsController)
  .use(reportsController)
  .use(budgetsController)
  .use(recurringController)
  .use(remindersController)
  .use(notificationsController)
  .use(pushController)
  .use(goalsController)
  .use(fxController)
  .use(peopleController)
  .use(usersController)
  .use(splitGroupsController)
  .use(splitsController)
  .use(settlementsController)
  .use(chatController)
  .use(accountControllers)
  .use(eventsController)
  .use(booksController)
  .use(attachmentsController)
  .use(receiptsController)
  .use(sharesController)
  .use(personSharesController)
  .use(agentsController);

const adminControllers = new Elysia({ name: "admin_controllers" })
  .use(adminController)
  .use(systemConfigController);

export const mainController = new Elysia({
  name: "router",
  prefix: "/api",
})
  .use(
    agentController(() =>
      userControllers.routes.map((r) => ({ ...r, path: `/api${r.path}` })),
    ),
  )
  .use(authController)
  .use(publicSharesController)
  .use(publicPersonSharesController)
  .use(userControllers)
  .use(adminControllers);
