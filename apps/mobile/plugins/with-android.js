const {
  withAppBuildGradle,
  withGradleProperties,
  withStringsXml,
  AndroidConfig,
} = require("expo/config-plugins");

/**
 * Android-only native settings.
 *
 * - Launcher label "SpentOwl". `expo.name` stays "Finance Tracker" because
 *   it also names the iOS Xcode project/scheme (iOS shows SpentOwl through
 *   CFBundleDisplayName).
 * - Release signing: the upload key named by SPENTOWL_UPLOAD_* in
 *   ~/.gradle/gradle.properties (kept off the repo; Play App Signing holds
 *   the real app key). Without them release builds fall back to debug.
 * - Gradle: the template's 2 GB heap makes the dex merge fail or crawl on
 *   this project; the build cache lets repeat builds skip unchanged modules.
 */
const APP_LABEL = "SpentOwl";

const GRADLE_PROPS = {
  "org.gradle.jvmargs":
    "-Xmx4g -XX:MaxMetaspaceSize=1g -XX:+HeapDumpOnOutOfMemoryError",
  "org.gradle.caching": "true",
  "org.gradle.parallel": "true",
};

function withLabel(config) {
  return withStringsXml(config, (cfg) => {
    cfg.modResults = AndroidConfig.Strings.setStringItem(
      [{ $: { name: "app_name", translatable: "false" }, _: APP_LABEL }],
      cfg.modResults,
    );
    return cfg;
  });
}

function withGradle(config) {
  return withGradleProperties(config, (cfg) => {
    for (const [key, value] of Object.entries(GRADLE_PROPS)) {
      const item = cfg.modResults.find(
        (p) => p.type === "property" && p.key === key,
      );
      if (item) item.value = value;
      else cfg.modResults.push({ type: "property", key, value });
    }
    return cfg;
  });
}

const SIGNING = `
        release {
            if (project.hasProperty('SPENTOWL_UPLOAD_STORE_FILE')) {
                storeFile file(SPENTOWL_UPLOAD_STORE_FILE)
                storePassword SPENTOWL_UPLOAD_STORE_PASSWORD
                keyAlias SPENTOWL_UPLOAD_KEY_ALIAS
                keyPassword SPENTOWL_UPLOAD_KEY_PASSWORD
            }
        }`;

function withReleaseSigning(config) {
  return withAppBuildGradle(config, (cfg) => {
    let g = cfg.modResults.contents;
    if (!g.includes("SPENTOWL_UPLOAD_STORE_FILE")) {
      g = g.replace(/(signingConfigs \{\s*debug \{[^}]*\})/, `$1${SIGNING}`);
      // The release build type uses the release config when the key exists.
      g = g.replace(
        /(release \{\s*\/\/ Caution![^\n]*\n[^\n]*\n\s*)signingConfig signingConfigs\.debug/,
        "$1signingConfig project.hasProperty('SPENTOWL_UPLOAD_STORE_FILE') ? signingConfigs.release : signingConfigs.debug",
      );
    }
    cfg.modResults.contents = g;
    return cfg;
  });
}

module.exports = function withAndroid(config) {
  return withReleaseSigning(withGradle(withLabel(config)));
};
