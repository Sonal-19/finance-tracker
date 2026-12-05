/**
 * The one place the app's display currency is named. Amounts are integers
 * in minor units (paise for INR) everywhere; screens never hard-code a
 * symbol ("₹", "Rs") and ask here instead, so the currency (and the locale
 * that groups its digits) can change without touching every screen.
 * Shared with the web and the iPhone app: keep it React Native-safe.
 */
export const APP_CURRENCY = "INR";
export const APP_LOCALE = "en-IN";

/** "₹" for INR, "$" for USD…: the symbol Intl prints for the code. Read
 * off a formatted zero (Hermes on iOS has no `formatToParts` and no
 * `narrowSymbol`), dropping the digits, separators and spaces. */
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
