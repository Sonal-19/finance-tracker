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
    $accent: { color: "#0f766e", darkColor: "#2dd4bf" },
    $widgetBackground: { color: "#ffffff", darkColor: "#121a21" },
    Income: { color: "#0f766e", darkColor: "#5eead4" },
    Expense: { color: "#c2410c", darkColor: "#fb923c" },
    Hero: { color: "#0f766e", darkColor: "#1c8376" },
    HeroEnd: { color: "#0b534d", darkColor: "#145c53" },
  },
  frameworks: ["SwiftUI", "WidgetKit", "ActivityKit", "AppIntents"],
  entitlements: {
    "com.apple.security.application-groups":
      config.ios.entitlements["com.apple.security.application-groups"],
  },
});
