export const DATABASE_URL =
  process.env.DATABASE_URL || "postgres://localhost/finance_tracker";

/** Postgres connections kept by the API process. */
export const DB_POOL_MAX = Number(process.env.DB_POOL_MAX ?? 10);

export const IS_PROD = process.env.NODE_ENV === "production";

export const PORT = Number(process.env.PORT ?? 4300);

/** Rolling session length for opaque auth tokens (auths table + in-memory cache). */
export const SESSION_DAYS = Number(process.env.SESSION_DAYS ?? 30);

export const ALLOWED_ORIGIN_HOSTS = (
  process.env.ALLOWED_ORIGINS || "http://localhost:3300"
).split(",");

export const SMTP = {
  host: process.env.SMTP_HOST || "",
  port: Number(process.env.SMTP_PORT ?? 587),
  user: process.env.SMTP_USER || "",
  pass: process.env.SMTP_PASS || "",
  from: process.env.SMTP_FROM || process.env.SMTP_USER || "",
};

/** OTP accepted for every flow outside production. */
export const DEV_OTP = "123456";

/** All dates are bucketed in this timezone. */
export const APP_TZ = "Asia/Kolkata";

/** Web Push (VAPID) for reminders. Without the keys push is off and
 * reminders only reach the in-app notification inbox. */
export const VAPID = {
  publicKey: process.env.VAPID_PUBLIC_KEY || "",
  privateKey: process.env.VAPID_PRIVATE_KEY || "",
  subject: process.env.VAPID_SUBJECT || "https://spentowl.com",
};

/** USD→INR used only if every exchange-rate source is unreachable. */
export const FX_FALLBACK_USD_INR = Number(
  process.env.FX_FALLBACK_USD_INR ?? 95,
);

/** WebAuthn relying party. `RP_ID` must equal the browser's hostname exactly
 * (no scheme/port); a passkey registered for one RP_ID is useless on another. */
export const RP_ID =
  process.env.RP_ID || (IS_PROD ? "spentowl.com" : "localhost");

/** Exact origins a passkey ceremony may come from. `null` (dev only) means
 * any `http://localhost:*` origin. */
export const RP_ALLOWED_ORIGINS: string[] | null = process.env.RP_ORIGINS
  ? process.env.RP_ORIGINS.split(",")
  : IS_PROD
    ? ["https://spentowl.com"]
    : null;

/** Object storage for attachments (Cloudflare R2 or any S3). With any of
 * these missing, files go to `LOCAL_STORAGE_DIR` on disk instead. */
export const S3_ACCESS_KEY_ID = process.env.S3_ACCESS_KEY_ID || "";
export const S3_SECRET_ACCESS_KEY = process.env.S3_SECRET_ACCESS_KEY || "";
export const S3_ENDPOINT = process.env.S3_ENDPOINT || "";
export const S3_BUCKET = process.env.S3_BUCKET || "";
export const S3_REGION = process.env.S3_REGION || "auto";
export const S3_CONFIGURED = !!(
  S3_ACCESS_KEY_ID &&
  S3_SECRET_ACCESS_KEY &&
  S3_ENDPOINT &&
  S3_BUCKET
);
export const LOCAL_STORAGE_DIR = process.env.LOCAL_STORAGE_DIR || "./storage";

/** Google Document AI (OCR processor) for receipt scanning. Without these
 * the scan button never shows, whatever SYSTEM_CONFIG.SCAN says. */
export const DOCAI = {
  projectId: process.env.GOOGLE_PROJECT_ID || "",
  processorId: process.env.GOOGLE_PROCESSOR_ID || "",
  location: process.env.GOOGLE_DOCAI_LOCATION || "asia-south1",
  /** the service account's JSON key, base64-encoded */
  serviceAccountB64: process.env.GOOGLE_SERVICE_ACCOUNT_KEY_B64 || "",
};

/** APNs (iOS app pushes, sent straight to Apple, no Firebase). A token-based
 * .p8 key from developer.apple.com → Keys, base64-encoded. Without it iOS
 * devices still register but get nothing. */
export const APNS = {
  keyId: process.env.APNS_KEY_ID || "",
  teamId: process.env.APNS_TEAM_ID || "",
  keyP8B64: process.env.APNS_KEY_P8_B64 || "",
  /** The app's bundle id. */
  topic: process.env.APNS_TOPIC || "lol.u4.ft",
};

/** FCM HTTP v1 (Android app pushes). The Firebase project's service account
 * (falls back to the Document AI one, if it is in the same project). */
export const FCM = {
  projectId: process.env.FIREBASE_PROJECT_ID || "",
  serviceAccountB64:
    process.env.FIREBASE_SERVICE_ACCOUNT_KEY_B64 ||
    process.env.GOOGLE_SERVICE_ACCOUNT_KEY_B64 ||
    "",
};
