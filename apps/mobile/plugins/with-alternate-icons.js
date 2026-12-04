// Alternate app icons (Settings → App icon). For each id it writes an `AppIcon-<id>.appiconset`
// (one 1024 PNG, iOS scales it) into the app's asset catalog and lists them in the app target's
// ASSETCATALOG_COMPILER_ALTERNATE_APPICON_NAMES, so `setAlternateIconName("AppIcon-<id>")` works.
// The PNGs come from `bun brand/build.ts` (assets/icons/<id>.png).
const fs = require("node:fs");
const path = require("node:path");
const { withDangerousMod, withXcodeProject } = require("expo/config-plugins");

const setName = (id) => `AppIcon-${id}`;

/** @type {import("expo/config-plugins").ConfigPlugin<{ icons: string[]; dir: string }>} */
module.exports = function withAlternateIcons(input, { icons, dir }) {
  const config = withDangerousMod(input, [
    "ios",
    async (cfg) => {
      const { projectRoot, platformProjectRoot, projectName } = cfg.modRequest;
      const catalog = path.join(
        platformProjectRoot,
        projectName,
        "Images.xcassets",
      );
      for (const id of icons) {
        const src = path.join(projectRoot, dir, `${id}.png`);
        if (!fs.existsSync(src))
          throw new Error(
            `with-alternate-icons: missing ${src} (run bun brand/build.ts)`,
          );
        const set = path.join(catalog, `${setName(id)}.appiconset`);
        fs.mkdirSync(set, { recursive: true });
        fs.copyFileSync(src, path.join(set, "icon.png"));
        fs.writeFileSync(
          path.join(set, "Contents.json"),
          `${JSON.stringify(
            {
              images: [
                {
                  filename: "icon.png",
                  idiom: "universal",
                  platform: "ios",
                  size: "1024x1024",
                },
              ],
              info: { author: "expo", version: 1 },
            },
            null,
            2,
          )}\n`,
        );
      }
      return cfg;
    },
  ]);

  return withXcodeProject(config, (cfg) => {
    const project = cfg.modResults;
    const targets = project.pbxNativeTargetSection();
    const lists = project.pbxXCConfigurationList();
    const configs = project.pbxXCBuildConfigurationSection();
    for (const key of Object.keys(targets)) {
      const target = targets[key];
      if (
        typeof target !== "object" ||
        target.productType !== '"com.apple.product-type.application"'
      )
        continue;
      const list = lists[target.buildConfigurationList];
      for (const { value } of list.buildConfigurations) {
        const settings = configs[value].buildSettings;
        settings.ASSETCATALOG_COMPILER_ALTERNATE_APPICON_NAMES = `"${icons.map(setName).join(" ")}"`;
        settings.ASSETCATALOG_COMPILER_INCLUDE_ALL_APPICON_ASSETS = "YES";
      }
    }
    return cfg;
  });
};
