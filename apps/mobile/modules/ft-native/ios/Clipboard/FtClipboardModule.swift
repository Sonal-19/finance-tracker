import ExpoModulesCore
import UIKit

public class FtClipboardModule: Module {
  public func definition() -> ModuleDefinition {
    Name("FtClipboard")

    Function("setString") { (text: String) in
      UIPasteboard.general.string = text
    }
  }
}
