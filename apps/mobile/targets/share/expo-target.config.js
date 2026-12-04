/**
 * "SpentOwl" in the share sheet (Photos, Files, Safari, any app sharing an
 * image): saves the photo into the App Group and opens the app, which reads
 * it like a scanned receipt (`useSharedReceipt` in `src/lib/share-in.ts`).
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
