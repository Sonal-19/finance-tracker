/**
 * Store listings for the native apps. One place for the ids so the website
 * (landing badges, the phone "Get the app" banner, Safari's Smart App Banner
 * in `apps/web/index.html`) and the apps themselves agree.
 * Shared with the web and the mobile app: keep it React Native-safe.
 */
export const ANDROID_PACKAGE = "lol.u4.ft";
export const PLAY_STORE_URL = `https://play.google.com/store/apps/details?id=${ANDROID_PACKAGE}`;

/** App Store Connect Apple ID of `lol.u4.ft` (also in index.html's
 * `apple-itunes-app` meta tag). */
export const IOS_APP_STORE_ID = "6842924085";
export const APP_STORE_URL = `https://apps.apple.com/app/spentowl/id${IOS_APP_STORE_ID}`;

/** Flip to true once the iPhone app is out of review and on the App Store:
 * the web then links to it instead of saying "coming soon". */
export const IOS_APP_LIVE = false;

/** The apps' URL scheme (`expo.scheme` in apps/mobile/app.json). */
export const APP_SCHEME = "financetracker";
