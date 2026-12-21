import { foreignCurrencies } from "$/lib/services/fx-service";
import { tEnum } from "$/lib/utils/schema";
import { t } from "elysia";

import { tDate } from "./_common";

export const FxRateQuerySchema = t.Object({
  currency: tEnum(foreignCurrencies),
  date: t.Optional(tDate),
});
