export const DATABASE_URL =
  process.env.DATABASE_URL || "postgres://localhost/finance_tracker";

export const DB_POOL_MAX = Number(process.env.DB_POOL_MAX ?? 10);

export const IS_PROD = process.env.NODE_ENV === "production";

export const PORT = Number(process.env.PORT ?? 4300);

export const SESSION_DAYS = Number(process.env.SESSION_DAYS ?? 30);

export const ALLOWED_ORIGIN_HOSTS = (
  process.env.ALLOWED_ORIGINS || "http://localhost:3300"
).split(",");

export const U4_SERVICES = {
  url: process.env.U4SERVICE_URL || "https://apis.u4.lol",
  key: process.env.U4SERVICE_API_KEY || "",
};

export const DEV_OTP = "123456";

export const APP_TZ = "Asia/Kolkata";

export const VAPID = {
  publicKey: process.env.VAPID_PUBLIC_KEY || "",
  privateKey: process.env.VAPID_PRIVATE_KEY || "",
  subject: process.env.VAPID_SUBJECT || "https://spentowl.com",
};

export const FX_FALLBACK_USD_INR = Number(
  process.env.FX_FALLBACK_USD_INR ?? 95,
);

// `RP_ID` must equal the browser's hostname exactly; a passkey made for one RP_ID is useless on another.
export const RP_ID =
  process.env.RP_ID || (IS_PROD ? "spentowl.com" : "localhost");

export const RP_ALLOWED_ORIGINS: string[] | null = process.env.RP_ORIGINS
  ? process.env.RP_ORIGINS.split(",")
  : IS_PROD
    ? ["https://spentowl.com"]
    : null;

// Keep in step with apps/web/public/.well-known/assetlinks.json.
const ANDROID_CERT_SHA256 = (
  process.env.ANDROID_CERT_SHA256 ||
  [
    "00:DA:7D:B3:1C:8B:B7:AD:07:C3:0B:BB:6B:16:A3:7A:E1:17:88:5D:5E:D3:7F:A0:9B:11:8D:D2:3E:C4:E2:01",
    "43:19:FD:BB:63:B0:7A:D6:94:E5:6B:80:B3:D6:A7:03:0F:03:65:EE:1C:FE:89:ED:60:11:DF:2D:52:6C:7F:6D",
    "F3:20:D5:1C:21:01:77:3C:15:AB:EA:CA:43:81:42:EF:EB:40:27:70:00:D1:DE:47:F7:A5:4D:E6:6A:55:B1:B4",
    "FC:C3:B3:BC:53:0B:60:4A:9A:26:BF:64:03:AA:37:EB:A7:56:DE:96:4D:ED:50:4A:7E:50:78:EA:A9:E6:FA:2C",
    "FA:C6:17:45:DC:09:03:78:6F:B9:ED:E6:2A:96:2B:39:9F:73:48:F0:BB:6F:89:9B:83:32:66:75:91:03:3B:9C",
  ].join(",")
).split(",");

export const ANDROID_ORIGINS = ANDROID_CERT_SHA256.map(
  (hex: string) =>
    `android:apk-key-hash:${Buffer.from(hex.replaceAll(":", ""), "hex").toString("base64url")}`,
);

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

export const APNS = {
  keyId: process.env.APNS_KEY_ID || "",
  teamId: process.env.APNS_TEAM_ID || "",
  keyP8B64: process.env.APNS_KEY_P8_B64 || "",
  topic: process.env.APNS_TOPIC || "lol.u4.ft",
};

export const FCM = {
  projectId: process.env.FIREBASE_PROJECT_ID || "",
  serviceAccountB64: process.env.FIREBASE_SERVICE_ACCOUNT_KEY_B64 || "",
};

export const SITE_URL =
  process.env.SITE_URL ||
  (IS_PROD ? "https://spentowl.com" : "http://localhost:3300");

export const GOOGLE_CLIENTS = {
  web:
    process.env.GOOGLE_WEB_CLIENT_ID ||
    "103590730078-s7tal00v3flupmmacbmj6hojvgcaccmp.apps.googleusercontent.com",
  ios:
    process.env.GOOGLE_IOS_CLIENT_ID ||
    "103590730078-o769tcfope6d7ld3pd57489ro3f4ort9.apps.googleusercontent.com",
};

export const APPLE_SIGN_IN = {
  appId: APNS.topic,
  serviceId: process.env.APPLE_SERVICE_ID || "lol.u4.ft.web",
  keyId: process.env.APPLE_SIGN_IN_KEY_ID || APNS.keyId,
  teamId: APNS.teamId,
  keyP8B64: process.env.APPLE_SIGN_IN_KEY_P8_B64 || APNS.keyP8B64,
};
