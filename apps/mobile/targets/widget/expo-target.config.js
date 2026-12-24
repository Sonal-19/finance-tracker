module.exports = (config) => ({
  type: "widget",
  name: "FinanceWidgets",
  displayName: "SpentOwl",
  bundleIdentifier: ".widgets",
  deploymentTarget: "18.0",
  icon: "../../assets/images/icon.png",
  colors: {
    $accent: { light: "#0f766e", dark: "#2dd4bf" },
    $widgetBackground: { light: "#ffffff", dark: "#151518" },
    Income: { light: "#15803d", dark: "#6ee7a0" },
    Expense: { light: "#c2410c", dark: "#fb923c" },
    Hero: { light: "#0f766e", dark: "#027a6d" },
    HeroEnd: { light: "#004b45", dark: "#004e45" },
  },
  frameworks: ["SwiftUI", "WidgetKit", "ActivityKit", "AppIntents"],
  entitlements: {
    "com.apple.security.application-groups":
      config.ios.entitlements["com.apple.security.application-groups"],
  },
});
