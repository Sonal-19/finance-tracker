import ExpoModulesCore
import UIKit

/// A view drawn into a JPEG (share cards). JS: `FtSnapshot` (src/snapshot.ts).
public class FtSnapshotModule: Module {
  public func definition() -> ModuleDefinition {
    Name("FtSnapshot")

    AsyncFunction("capture") { (view: UIView, quality: Double) -> String in
      let format = UIGraphicsImageRendererFormat.preferred()
      format.opaque = true
      let image = UIGraphicsImageRenderer(bounds: view.bounds, format: format).image { _ in
        view.drawHierarchy(in: view.bounds, afterScreenUpdates: true)
      }
      guard let data = image.jpegData(compressionQuality: quality) else {
        throw SnapshotException()
      }
      let file = FileManager.default.temporaryDirectory
        .appendingPathComponent("snapshot-\(UUID().uuidString).jpg")
      try data.write(to: file)
      return file.absoluteString
    }.runOnQueue(.main)
  }
}

private final class SnapshotException: Exception {
  override var reason: String { "Couldn't draw the picture" }
}
