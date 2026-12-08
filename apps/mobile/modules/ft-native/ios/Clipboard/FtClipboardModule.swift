import ExpoModulesCore
import UIKit

/// Copy text (amounts, links, UPI IDs). JS: `FtClipboard` (src/clipboard.ts).
public class FtClipboardModule: Module {
  public func definition() -> ModuleDefinition {
    Name("FtClipboard")

    Function("setString") { (text: String) in
      UIPasteboard.general.string = text
    }
  }
}
