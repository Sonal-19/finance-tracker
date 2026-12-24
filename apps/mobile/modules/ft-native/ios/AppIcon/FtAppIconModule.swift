import ExpoModulesCore
import UIKit

public class FtAppIconModule: Module {
  public func definition() -> ModuleDefinition {
    Name("FtAppIcon")

    AsyncFunction("appIcon") { () -> String? in
      UIApplication.shared.alternateIconName
    }.runOnQueue(.main)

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
