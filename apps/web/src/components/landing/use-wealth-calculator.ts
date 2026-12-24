import { useState } from "react";

import { formatAmountShort, toAmount } from "@/lib/format";

export function useWealthCalculator() {
  const [income, setIncome] = useState<number>(75000);
  const [savingsRate, setSavingsRate] = useState<number>(30);
  const [years, setYears] = useState<number>(5);
  const [cagr, setCagr] = useState<number>(12);

  const monthlySavings = (income * savingsRate) / 100;
  const yearlySavings = monthlySavings * 12;
  const months = years * 12;
  const r = cagr / 100 / 12;

  const futureValue = Math.round(
    monthlySavings * (((1 + r) ** months - 1) / r) * (1 + r),
  );
  const totalInvested = monthlySavings * months;
  const compoundInterest = Math.max(0, futureValue - totalInvested);
  const principalRatio = Math.max(
    8,
    Math.min(92, Math.round((totalInvested / futureValue) * 100)),
  );
  const gainRatio = 100 - principalRatio;
  const multiplier = (futureValue / (totalInvested || 1)).toFixed(2);

  const formatCompactInr = (val: number) => formatAmountShort(toAmount(val));
  return {
    income,
    setIncome,
    savingsRate,
    setSavingsRate,
    years,
    setYears,
    cagr,
    setCagr,
    monthlySavings,
    yearlySavings,
    futureValue,
    totalInvested,
    compoundInterest,
    principalRatio,
    gainRatio,
    multiplier,
    formatCompactInr,
  };
}

export type WealthCalculatorState = ReturnType<typeof useWealthCalculator>;
