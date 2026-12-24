import ExpoModulesCore
import UIKit

public class FtShareModule: Module {
  public func definition() -> ModuleDefinition {
    Name("FtShare")

    AsyncFunction("shareImage") { (uri: String?, text: String?, promise: Promise) in
      guard var host = self.appContext?.utilities?.currentViewController() else {
        return promise.reject("ERR_SHARE", "Nothing to show the share sheet from")
      }
      while let top = host.presentedViewController, !top.isBeingDismissed { host = top }
      var items: [Any] = []
      if let uri, let url = URL(string: uri), let image = UIImage(contentsOfFile: url.path) {
        items.append(image)
      }
      if let text, !text.isEmpty { items.append(text) }
      if items.isEmpty { return promise.resolve(false) }
      let sheet = UIActivityViewController(activityItems: items, applicationActivities: nil)
      sheet.completionWithItemsHandler = { _, completed, _, _ in promise.resolve(completed) }
      sheet.popoverPresentationController?.sourceView = host.view
      sheet.popoverPresentationController?.sourceRect = CGRect(
        x: host.view.bounds.midX, y: host.view.bounds.midY, width: 0, height: 0)
      host.present(sheet, animated: true)
    }.runOnQueue(.main)
  }
}
