// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require("eslint/config");
const expoConfig = require("eslint-config-expo/flat");

module.exports = defineConfig([
  expoConfig,
  {
    // `.expo/` is generated (typed routes).
    ignores: ["dist/*", ".expo/*"],
  },
  {
    rules: {
      // Apostrophes and quotes in copy are fine in React Native text (no
      // HTML); still catch the stray `>` / `}` this rule exists for.
      "react/no-unescaped-entities": ["error", { forbid: [">", "}"] }],
    },
  },
]);
