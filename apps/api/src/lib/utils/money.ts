const inrFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export const formatAmount = (value?: number | string | null) =>
  inrFormatter.format(Number(value ?? 0) / 100);

export const rupees = (value: number) => Math.round(value * 100);

export const amountOf = (value: number | string | null | undefined) =>
  Number(value ?? 0);
