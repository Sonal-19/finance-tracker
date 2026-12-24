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
