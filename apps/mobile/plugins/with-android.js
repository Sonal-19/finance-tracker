const {
  withAndroidManifest,
  withAppBuildGradle,
  withGradleProperties,
  withAndroidStyles,
  withStringsXml,
  AndroidConfig,
} = require("expo/config-plugins");

// `expo.name` stays "Finance Tracker": it also names the iOS Xcode project.
const APP_LABEL = "SpentOwl";

const GRADLE_PROPS = {
  "org.gradle.jvmargs":
    "-Xmx4g -XX:MaxMetaspaceSize=1g -XX:+HeapDumpOnOutOfMemoryError",
  "org.gradle.caching": "true",
  "org.gradle.parallel": "true",
  "expo.gif.enabled": "false",
  "expo.webp.enabled": "false",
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

function withDialogs(config) {
  return withAndroidStyles(config, (cfg) => {
    cfg.modResults = AndroidConfig.Styles.assignStylesValue(cfg.modResults, {
      add: true,
      parent: AndroidConfig.Styles.getAppThemeGroup(),
      name: "alertDialogTheme",
      value: "@style/FtAlertDialog",
    });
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

function withAppGradle(config) {
  return withAppBuildGradle(config, (cfg) => {
    let g = cfg.modResults.contents;
    if (!g.includes("SPENTOWL_UPLOAD_STORE_FILE")) {
      g = g.replace(/(signingConfigs \{\s*debug \{[^}]*\})/, `$1${SIGNING}`);
      g = g.replace(
        /(release \{\s*\/\/ Caution![^\n]*\n[^\n]*\n\s*)signingConfig signingConfigs\.debug/,
        "$1signingConfig project.hasProperty('SPENTOWL_UPLOAD_STORE_FILE') ? signingConfigs.release : signingConfigs.debug",
      );
    }
    if (!g.includes("localeFilters"))
      g = g.replace(
        /androidResources \{\n/,
        "androidResources {\n        localeFilters += ['en']\n",
      );
    cfg.modResults.contents = g;
    return cfg;
  });
}

function withShareTarget(config) {
  return withAndroidManifest(config, (cfg) => {
    const activity = AndroidConfig.Manifest.getMainActivityOrThrow(
      cfg.modResults,
    );
    activity["intent-filter"] ??= [];
    const filters = activity["intent-filter"];
    const has = filters.some((f) =>
      f.action?.some(
        (a) => a.$["android:name"] === "android.intent.action.SEND",
      ),
    );
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(
      cfg.modResults,
    );
    cfg.modResults.manifest.$["xmlns:tools"] ??=
      "http://schemas.android.com/tools";
    app["meta-data"] ??= [];
    const meta = app["meta-data"];
    if (
      !meta.some(
        (m) => m.$["android:name"] === "com.google.mlkit.vision.DEPENDENCIES",
      )
    )
      meta.push({
        $: {
          "android:name": "com.google.mlkit.vision.DEPENDENCIES",
          "android:value": "ocr,barcode_ui",
          "tools:replace": "android:value",
        },
      });
    const share = (action, mimeTypes) => ({
      action: [{ $: { "android:name": `android.intent.action.${action}` } }],
      category: [{ $: { "android:name": "android.intent.category.DEFAULT" } }],
      data: mimeTypes.map((m) => ({ $: { "android:mimeType": m } })),
    });
    if (!has)
      filters.push(
        share("SEND", ["image/*", "application/pdf", "text/plain"]),
        share("SEND_MULTIPLE", ["image/*", "*/*"]),
      );
    return cfg;
  });
}

module.exports = function withAndroid(config) {
  return withShareTarget(
    withAppGradle(withGradle(withDialogs(withLabel(config)))),
  );
};
