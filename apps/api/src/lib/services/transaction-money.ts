import type { Currency } from "$/lib/validations/transaction-validations";

import { fxService } from "./fx-service";

export async function convert(
  amount: number,
  currency: Currency,
  date: string,
  manualRate?: number,
) {
  if (currency === "INR")
    return {
      amount,
      originalAmount: null,
      originalCurrency: null,
      fxRate: null,
    };
  const rate = manualRate ?? (await fxService.forDate(currency, date)).rate;
  return {
    amount: Math.round(amount * rate),
    originalAmount: amount,
    originalCurrency: currency,
    fxRate: rate,
  };
}
