import ExpoModulesCore
import UIKit

/// The Home Screen icon. JS: `FtAppIcon` (src/app-icon.ts). iPhone only.
public class FtAppIconModule: Module {
  public func definition() -> ModuleDefinition {
    Name("FtAppIcon")

    /// The alternate icon in use ("AppIcon-<id>"), nil for the default one.
    AsyncFunction("appIcon") { () -> String? in
      UIApplication.shared.alternateIconName
    }.runOnQueue(.main)

    /// Switches the Home Screen icon; nil goes back to the default. iOS shows its own notice.
    AsyncFunction("setAppIcon") { (name: String?, promise: Promise) in
      guard UIApplication.shared.supportsAlternateIcons else {
        promise.reject("ERR_APP_ICON", "This device can't change the app icon")
        return
      }
      UIApplication.shared.setAlternateIconName(name) { error in
        if let error {
          promise.reject("ERR_APP_ICON", error.localizedDescription)
        } else {
          promise.resolve(nil)
        }
      }
    }.runOnQueue(.main)
  }
}
