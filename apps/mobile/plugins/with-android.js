const {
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

module.exports = function withAndroid(config) {
  return withGradle(withLabel(config));
};
