const path = require("node:path");

const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);

/**
 * Android gets our own cut of Material Symbols (scripts/make-symbols.ts)
 * wherever `expo-symbols` or the tab bar ask for the whole 1 MB font and its
 * 100 KB table of names.
 */
const OURS = [
  [
    /MaterialSymbols_400Regular\.ttf$/,
    "modules/ft-native/android/src/main/assets/fonts/FtSymbols.ttf",
  ],
  [/^\.\/symbols\.json$/, "src/lib/symbol-codes.json"],
];

const next = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, name, platform) => {
  const ours =
    platform === "android" ? OURS.find(([re]) => re.test(name)) : undefined;
  if (ours)
    return context.resolveRequest(
      context,
      path.join(__dirname, ours[1]),
      platform,
    );
  return (next ?? context.resolveRequest)(context, name, platform);
};

module.exports = config;
