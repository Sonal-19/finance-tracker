export const APP_CURRENCY = "INR";
export const APP_LOCALE = "en-IN";

export function currencySymbol(currency = APP_CURRENCY, locale = APP_LOCALE) {
  try {
    const zero = new Intl.NumberFormat(locale, {
      style: "currency",
      currency,
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(0);
    const symbol = zero.replace(/[\d\s.,  -]/g, "");
    return symbol || currency;
  } catch {
    return currency;
  }
}

export const CURRENCY_SYMBOL = currencySymbol();
