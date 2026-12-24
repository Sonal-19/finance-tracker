/**
 * "SpentOwl" in the share sheet (any app sharing a photo, PDF, text or
 * link): saves it into the App Group and opens the app, which turns it into
 * a new entry (`useSharedReceipt` in `src/lib/share-in.ts`).
 * @type {import('@bacons/apple-targets/app.plugin').ConfigFunction}
 */
module.exports = (config) => ({
  type: "share",
  name: "ShareReceipt",
  displayName: "SpentOwl",
  bundleIdentifier: ".share",
  deploymentTarget: "18.0",
  icon: "../../assets/images/icon.png",
  frameworks: ["UIKit", "UniformTypeIdentifiers"],
  entitlements: {
    "com.apple.security.application-groups":
      config.ios.entitlements["com.apple.security.application-groups"],
  },
});
