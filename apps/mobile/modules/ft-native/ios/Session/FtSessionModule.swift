import ExpoModulesCore
import Foundation
import Security
import WidgetKit

/// The session token and API address shared with the widget and App Intents
/// extensions. JS: `FtSession` (src/session.ts). iPhone only.
public class FtSessionModule: Module {
  public func definition() -> ModuleDefinition {
    Name("FtSession")

    /// Shares the session and API address with the extensions; nil token signs them out.
    Function("setSession") { (token: String?, apiUrl: String, group: String) in
      SharedKeychain.set(token, group: group)
      let defaults = UserDefaults(suiteName: group)
      defaults?.set(apiUrl, forKey: "apiUrl")
      if token == nil { defaults?.removeObject(forKey: "snapshot") }
      WidgetCenter.shared.reloadAllTimelines()
    }
  }
}

/// The session token, in a Keychain item the widget extension and App
/// Intents can read too (the App Group doubles as a keychain access group).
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
