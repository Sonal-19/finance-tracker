# ft-native: SpentOwl's own native code

One Expo package, **one small module per feature**. Each feature is a Swift
file, a Kotlin file and a typed JS handle with the same function names:

| Feature | iOS | Android | JS |
| --- | --- | --- | --- |
| Sounds | `ios/Sounds/` | `android/…/sounds/` | `FtSounds` |
| Christmas scene (3D trees, Santa and snow over the app; tune via `Sounds/SceneTune`) | `ios/Christmas/` | `android/…/christmas/` | `FtChristmas` |
| Festival scenes (New Year, Diwali, Holi, Eid over the app; tune via `Sounds/SceneTune`) | `ios/Festival/` | `android/…/festival/` | `FtFestival` |
| Receipts (camera, picker, OCR, crop) | `ios/Receipts/` | `android/…/receipts/` | `FtReceipts` |
| Share (out; in on Android) | `ios/Share/` | `android/…/share/` | `FtShare` |
| Receipt AI (Foundation Models) | `ios/Receipts/` | — | `FtReceiptAI` |
| Live Activity | `ios/LiveActivity/` | — | `FtLiveActivity` |
| App icon | `ios/AppIcon/` | — | `FtAppIcon` |
| Session shared with extensions | `ios/Session/` | — | `FtSession` |
| Clipboard (copy text) | `ios/Clipboard/` | `android/…/clipboard/` | `FtClipboard` |
| File upload | `ios/Upload/` | `android/…/upload/` | `FtUpload` |
| Quick Settings tiles | — | `android/…/tiles/` | `FtTiles` |
| Play in-app updates | — | `android/…/appupdate/` | `FtAppUpdate` |
| QR codes (module grid; JS draws the style) | `ios/Qr/` | `android/…/qr/` | `FtQr` |
| View → JPEG (share cards) | `ios/Snapshot/` | `android/…/snapshot/` | `FtSnapshot` |
| Key-value store (replaces expo-sqlite's kv-store) | `ios/Kv/` | `android/…/kv/` | `FtKv` |
| Connection state + changes | `ios/Network/` | `android/…/network/` | `FtNetwork` |
| Tab bar minimized / expanded (iOS 26+) | `ios/TabBar/` | — | `FtTabBar` |
| Continue with Apple / Google (Apple: the sheet and its button, iOS only) | `ios/Social/` | `android/…/social/` | `FtSocial` |
| List rows (Material 3 views, data-only rows) | — | `android/…/list/` | `FtList` |
| AI scan button view (menu + hold) | `ios/ScanButton/` | — | `FtScanButton` |

`android/…` is `android/src/main/java/lol/u4/ft/ftnative`. A handle is `null`
where its module doesn't exist (the other platform, the web), so call it with
`?.`: `FtSounds?.playSound("income")`.

`bun run typecheck` runs `scripts/check-native.ts`, which fails if a module
isn't registered, has no JS handle, or a function is missing on a platform.

## Add a function to a feature

1. Add it to the Swift module (`Function("name") { … }` or `AsyncFunction`).
2. Add it to the Kotlin module with the same name.
3. Add it to the feature's type in `src/<feature>.ts`. Only one platform on
   purpose? Put `@platform ios` (or `android`) in its JSDoc.

Then call it: `FtX?.name(…)`.

## Add a new feature

1. `ios/<Feature>/Ft<Feature>Module.swift`:

   ```swift
   import ExpoModulesCore

   public class FtThingModule: Module {
     public func definition() -> ModuleDefinition {
       Name("FtThing")
       Function("doIt") { (value: String) -> Bool in true }
     }
   }
   ```

2. `android/src/main/java/lol/u4/ft/ftnative/<feature>/Ft<Feature>Module.kt`:

   ```kotlin
   package lol.u4.ft.ftnative.thing

   import expo.modules.kotlin.modules.Module
   import expo.modules.kotlin.modules.ModuleDefinition

   class FtThingModule : Module() {
     override fun definition() = ModuleDefinition {
       Name("FtThing")
       Function("doIt") { value: String -> true }
     }
   }
   ```

3. Register it in `expo-module.config.json`: `"FtThingModule"` under
   `apple.modules`, `"lol.u4.ft.ftnative.thing.FtThingModule"` under
   `android.modules`. A one-platform feature goes in one list only.
4. `src/thing.ts`, exported from `index.ts`:

   ```ts
   import { load } from "./load";

   export type FtThingModule = {
     doIt(value: string): boolean;
   };

   export const FtThing = load<FtThingModule>("FtThing");
   ```

5. Rebuild the app (new native code): iOS `bun run ios:sim` (after
   `pod install` in `ios/` for a new Swift file), Android `./gradlew
   :app:assembleDebug`. `bun run typecheck` tells you what's missing.

## Notes

- Bundled files: iOS resources are listed in `ios/FtNative.podspec`
  (`s.resources`); Android ones go in `android/src/main/res/`. Native libraries
  a feature needs go in the podspec (`s.frameworks`, `s.dependency`) or
  `android/build.gradle`.
- Don't rename or move a class that Android or iOS knows by name:
  `AddExpenseTile` / `ScanReceiptTile` (`android/…/Tiles.kt`) are kept by their
  class names for tiles a user already added; `SpendingActivityAttributes` must
  match `targets/widget/LiveActivity.swift`.
- Before adding an npm package with native code, check whether a function here
  would do: see what it pulls in (`android/build.gradle`, podspec) first.
