import ExpoModulesCore
import Foundation
import Security
import WidgetKit

public class FtSessionModule: Module {
  public func definition() -> ModuleDefinition {
    Name("FtSession")

    Function("setSession") { (token: String?, apiUrl: String, group: String) in
      SharedKeychain.set(token, group: group)
      let defaults = UserDefaults(suiteName: group)
      defaults?.set(apiUrl, forKey: "apiUrl")
      if token == nil { defaults?.removeObject(forKey: "snapshot") }
      WidgetCenter.shared.reloadAllTimelines()
    }
  }
}

enum SharedKeychain {
  static let service = "lol.u4.ft.session"

  static func set(_ token: String?, group: String) {
    let base: [String: Any] = [
      kSecClass as String: kSecClassGenericPassword,
      kSecAttrService as String: service,
      kSecAttrAccount as String: "token",
      kSecAttrAccessGroup as String: group,
    ]
    SecItemDelete(base as CFDictionary)
    guard let token, !token.isEmpty else { return }
    var add = base
    add[kSecValueData as String] = Data(token.utf8)
    add[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlock
    SecItemAdd(add as CFDictionary, nil)
  }
}
