import ExpoModulesCore
import UIKit

/// Sharing out: the share card. JS: `FtShare` (src/share.ts). Sharing in on
/// iPhone is the share extension (targets/share/), not this module.
public class FtShareModule: Module {
  public func definition() -> ModuleDefinition {
    Name("FtShare")

    /// The system share sheet with a picture and/or a message. Given as a
    /// UIImage (not the file URL) so chat apps show a photo with the text as
    /// its caption; a file URL plus text is shared as a plain file. Resolves
    /// whether something was shared.
    AsyncFunction("shareImage") { (uri: String?, text: String?, promise: Promise) in
      guard var host = self.appContext?.utilities?.currentViewController() else {
        return promise.reject("ERR_SHARE", "Nothing to show the share sheet from")
      }
      // Present over whatever is on top (the share screen is itself a sheet;
      // presenting from a controller that's already presenting does nothing).
      while let top = host.presentedViewController, !top.isBeingDismissed { host = top }
      var items: [Any] = []
      if let uri, let url = URL(string: uri), let image = UIImage(contentsOfFile: url.path) {
        items.append(image)
      }
      if let text, !text.isEmpty { items.append(text) }
      if items.isEmpty { return promise.resolve(false) }
      let sheet = UIActivityViewController(activityItems: items, applicationActivities: nil)
      sheet.completionWithItemsHandler = { _, completed, _, _ in promise.resolve(completed) }
      // iPad: anchor the popover to the middle of the screen.
      sheet.popoverPresentationController?.sourceView = host.view
      sheet.popoverPresentationController?.sourceRect = CGRect(
        x: host.view.bounds.midX, y: host.view.bounds.midY, width: 0, height: 0)
      host.present(sheet, animated: true)
    }.runOnQueue(.main)
  }
}
