import { z } from "zod";

import type { SystemConfigData } from "@/hooks/use-passkeys";

// Mirrors apps/api/src/lib/validations/system-config-validations.ts.

/** The saved config, with its number inputs held as typed (so a field can
 * be cleared while typing). Every other key, known here or not, rides along
 * in `config` and goes back as it came. */
export type SystemConfigFormValues = {
  config: SystemConfigData;
  maxPasskeys: string;
  fxFallback: string;
  scanLimit: string;
};

const wholeNumber = (max: number, message: string) =>
  z
    .string()
    .refine(
      (v) =>
        v.trim() !== "" &&
        Number.isInteger(Number(v)) &&
        Number(v) >= 0 &&
        Number(v) <= max,
      message,
    );

export const zMaxPasskeys = wholeNumber(1000, "A whole number, 0 to 1,000");
export const zScanLimit = wholeNumber(10_000, "A whole number, 0 to 10,000");
export const zFxFallback = z
  .string()
  .refine(
    (v) => v.trim() !== "" && Number(v) >= 1 && Number(v) <= 10_000,
    "A rate from 1 to 10,000",
  );
export const zNoticeMessage = z.string().max(500, "At most 500 characters");

export const systemConfigValuesOf = (
  config: SystemConfigData,
): SystemConfigFormValues => ({
  config,
  maxPasskeys: String(config.AUTH.MAX_PASSKEYS_PER_USER),
  fxFallback: String(config.FX.FALLBACK_USD_INR),
  scanLimit: String(config.SCAN.DAILY_LIMIT_PER_USER),
});

/** Today's PATCH body: the whole config with the numbers put back. */
export const toSystemConfigPayload = (
  v: SystemConfigFormValues,
): SystemConfigData => ({
  ...v.config,
  AUTH: { ...v.config.AUTH, MAX_PASSKEYS_PER_USER: Number(v.maxPasskeys) },
  FX: { ...v.config.FX, FALLBACK_USD_INR: Number(v.fxFallback) },
  SCAN: { ...v.config.SCAN, DAILY_LIMIT_PER_USER: Number(v.scanLimit) },
});
