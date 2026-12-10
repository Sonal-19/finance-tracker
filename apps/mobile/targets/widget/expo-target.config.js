/**
 * The one extension: home/lock screen widgets, the Live Activity, Control
 * Center buttons and (via `_shared/`, also linked into the app) the App
 * Intents behind Siri and Shortcuts.
 * @type {import('@bacons/apple-targets/app.plugin').ConfigFunction}
 */
module.exports = (config) => ({
  type: "widget",
  name: "FinanceWidgets",
  displayName: "SpentOwl",
  bundleIdentifier: ".widgets",
  deploymentTarget: "18.0",
  icon: "../../assets/images/icon.png",
  colors: {
    $accent: { light: "#0f766e", dark: "#2dd4bf" },
    $widgetBackground: { light: "#ffffff", dark: "#121a21" },
    Income: { light: "#0f766e", dark: "#5eead4" },
    Expense: { light: "#c2410c", dark: "#fb923c" },
    Hero: { light: "#0f766e", dark: "#1c8376" },
    HeroEnd: { light: "#0b534d", dark: "#145c53" },
  },
  frameworks: ["SwiftUI", "WidgetKit", "ActivityKit", "AppIntents"],
  entitlements: {
    "com.apple.security.application-groups":
      config.ios.entitlements["com.apple.security.application-groups"],
  },
});
