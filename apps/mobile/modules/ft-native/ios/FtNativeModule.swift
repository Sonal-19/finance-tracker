import ActivityKit
import ExpoModulesCore
import Foundation
import Security
import UIKit
import WidgetKit

/**
 Must match `SpendingActivityAttributes` in targets/widget/LiveActivity.swift
 field for field: ActivityKit pairs the app's activity with the widget's UI
 by the type's name and its Codable shape.
 */
struct SpendingActivityAttributes: ActivityAttributes {
  public struct ContentState: Codable, Hashable {
    var spentToday: Int
    var spentMonth: Int
    var budget: Int?
    var count: Int
    var lastTitle: String?
    var lastAmount: Int?
    var lastType: String?
  }

  var title: String
}

struct ActivityStateRecord: Record {
  @Field var spentToday: Int = 0
  @Field var spentMonth: Int = 0
  @Field var budget: Int? = nil
  @Field var count: Int = 0
  @Field var lastTitle: String? = nil
  @Field var lastAmount: Int? = nil
  @Field var lastType: String? = nil

  var state: SpendingActivityAttributes.ContentState {
    .init(
      spentToday: spentToday, spentMonth: spentMonth, budget: budget, count: count,
      lastTitle: lastTitle, lastAmount: lastAmount, lastType: lastType)
  }
}

/** The session token, in a Keychain item the widget extension and App
 Intents can read too (the App Group doubles as a keychain access group). */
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

public class FtNativeModule: Module {
  /** Ends at the end of the day it was started (Asia/Kolkata). */
  private func endOfToday() -> Date {
    var cal = Calendar(identifier: .gregorian)
    cal.timeZone = TimeZone(identifier: "Asia/Kolkata") ?? .current
    let start = cal.startOfDay(for: Date())
    return cal.date(byAdding: .day, value: 1, to: start) ?? Date().addingTimeInterval(86_400)
  }

  private var current: Activity<SpendingActivityAttributes>? {
    Activity<SpendingActivityAttributes>.activities.first {
      $0.activityState == .active || $0.activityState == .stale
    }
  }

  private func resolveImage(_ result: Result<UIImage?, Error>, _ promise: Promise) {
    switch result {
    case .failure(let error):
      promise.reject("ERR_SCAN", error.localizedDescription)
    case .success(nil):
      promise.resolve(nil)
    case .success(let image?):
      DispatchQueue.global(qos: .userInitiated).async {
        do {
          promise.resolve(try ReceiptImage.save(image))
        } catch {
          promise.reject("ERR_SCAN", error.localizedDescription)
        }
      }
    }
  }

  private let sounds = Sounds()

  public func definition() -> ModuleDefinition {
    Name("FtNative")

    /// A short interface sound ("income" / "expense"), Sounds.swift.
    Function("playSound") { (name: String) in
      self.sounds.play(name)
    }

    /** Shares the session and API address with the extensions; nil token signs them out. */
    Function("setSession") { (token: String?, apiUrl: String, group: String) in
      SharedKeychain.set(token, group: group)
      let defaults = UserDefaults(suiteName: group)
      defaults?.set(apiUrl, forKey: "apiUrl")
      if token == nil { defaults?.removeObject(forKey: "snapshot") }
      WidgetCenter.shared.reloadAllTimelines()
    }

    /** The alternate icon in use ("AppIcon-<id>"), nil for the default one. */
    AsyncFunction("appIcon") { () -> String? in
      UIApplication.shared.alternateIconName
    }.runOnQueue(.main)

    /** Switches the Home Screen icon; nil goes back to the default. iOS shows its own notice. */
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

    // Receipt scanning on the device (ReceiptKit.swift).

    Function("canScanDocuments") { () -> Bool in
      DocumentCamera.isSupported
    }

    /** VisionKit document camera → saved upright JPEG, or nil when cancelled. */
    AsyncFunction("scanDocument") { (promise: Promise) in
      guard let host = self.appContext?.utilities?.currentViewController() else {
        return promise.reject("ERR_SCAN", "Nothing to show the camera from")
      }
      DocumentCamera.present(from: host) { result in
        self.resolveImage(result, promise)
      }
    }.runOnQueue(.main)

    /** The system photo picker → saved upright JPEG, or nil when cancelled. */
    AsyncFunction("pickPhoto") { (promise: Promise) in
      guard let host = self.appContext?.utilities?.currentViewController() else {
        return promise.reject("ERR_SCAN", "Nothing to show the picker from")
      }
      PhotoPicker.present(from: host) { result in
        self.resolveImage(result, promise)
      }
    }.runOnQueue(.main)

    /**
     * The system share sheet with a picture and/or a message. Given as a
     * UIImage (not the file URL) so chat apps show a photo with the text as
     * its caption; a file URL plus text is shared as a plain file. Resolves
     * whether something was shared.
     */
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

    /** Any image file (HEIC too) → upright JPEG under Documents/receipts. */
    AsyncFunction("prepareImage") { (uri: String) -> [String: Any] in
      try ReceiptImage.prepare(uri)
    }

    AsyncFunction("recognizeText") { (uri: String) -> [String: Any] in
      try await ReceiptOCR.read(uri)
    }

    /** The paper's four corners on a saved photo, or nil. */
    AsyncFunction("detectReceipt") { (uri: String) -> [Double]? in
      ReceiptCrop.detect(uri)
    }

    /** Quarter turns clockwise that make the photo upright. */
    AsyncFunction("uprightTurns") { (uri: String) -> Int in
      ReceiptCrop.uprightTurns(uri)
    }

    /** Turns, then flattens four corners into a new saved photo. */
    AsyncFunction("cropImage") { (uri: String, quad: [Double], turns: Int) -> [String: Any] in
      try ReceiptCrop.crop(uri, quad: quad, turns: turns)
    }

    Function("removeReceiptImage") { (uri: String) in
      ReceiptImage.remove(uri)
    }

    AsyncFunction("uploadFile") {
      (url: String, headers: [String: String], fields: [String: String], fileUri: String,
        fileName: String, mimeType: String) -> [String: Any] in
      try await Upload.send(
        url: url, headers: headers, fields: fields, fileUri: fileUri,
        fileName: fileName, mimeType: mimeType)
    }

    Function("sweepReceiptImages") { (keep: [String]) in
      ReceiptImage.sweep(keep: keep)
    }

    Function("aiStatus") { () -> String in
      ReceiptAI.status
    }

    Function("aiPrewarm") {
      ReceiptAI.prewarm()
    }

    AsyncFunction("aiReadReceipt") { (input: String) -> String? in
      try await ReceiptAI.read(input)
    }

    Function("areActivitiesEnabled") { () -> Bool in
      ActivityAuthorizationInfo().areActivitiesEnabled
    }

    Function("activeActivityId") { () -> String? in
      self.current?.id
    }

    AsyncFunction("startActivity") { (title: String, state: ActivityStateRecord) -> String in
      // One at a time: a second start just updates the running one.
      if let running = self.current {
        await running.update(ActivityContent(state: state.state, staleDate: self.endOfToday()))
        return running.id
      }
      let activity = try Activity.request(
        attributes: SpendingActivityAttributes(title: title),
        content: ActivityContent(state: state.state, staleDate: self.endOfToday()),
        pushType: nil)
      return activity.id
    }

    AsyncFunction("updateActivity") { (state: ActivityStateRecord) -> Bool in
      guard let running = self.current else { return false }
      await running.update(ActivityContent(state: state.state, staleDate: self.endOfToday()))
      return true
    }

    AsyncFunction("endActivity") { () in
      for activity in Activity<SpendingActivityAttributes>.activities {
        await activity.end(nil, dismissalPolicy: .immediate)
      }
    }
  }
}
