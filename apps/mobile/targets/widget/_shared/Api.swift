import Foundation
import ImageIO
import UniformTypeIdentifiers
import WidgetKit

/**
 The SpentOwl API from an App Intent (Siri, Shortcuts, Control Center), with
 the session the app shares through the App Group. Answers use the API's
 `{ data, message }` envelope; a non-2xx throws its message.
 */
enum Api {
  typealias JSON = [String: Any]

  static func request(_ path: String, method: String = "GET") throws -> URLRequest {
    guard let token = FT.token else { throw IntentFailure.signedOut }
    var req = URLRequest(url: URL(string: "\(FT.apiUrl)/api\(path)")!)
    req.httpMethod = method
    req.timeoutInterval = 45
    req.setValue("Bearer \(token)", forHTTPHeaderField: "authorization")
    let info = Bundle.main.infoDictionary
    req.setValue("ios", forHTTPHeaderField: "x-app-platform")
    req.setValue(info?["CFBundleShortVersionString"] as? String ?? "", forHTTPHeaderField: "x-app-version")
    req.setValue(info?["CFBundleVersion"] as? String ?? "", forHTTPHeaderField: "x-app-build")
    return req
  }

  /** Sends `req` and returns the envelope's `data` object. */
  static func send(_ req: URLRequest) async throws -> JSON {
    let (data, response) = try await URLSession.shared.data(for: req)
    let status = (response as? HTTPURLResponse)?.statusCode ?? 0
    let body = (try? JSONSerialization.jsonObject(with: data)) as? JSON
    if status == 401 { throw IntentFailure.signedOut }
    guard (200..<300).contains(status) else {
      throw IntentFailure.server(
        body?["message"] as? String ?? "SpentOwl couldn't do that (\(status)). Try again in a moment.")
    }
    return body?["data"] as? JSON ?? [:]
  }

  static func post(_ path: String, json: JSON) async throws -> JSON {
    var req = try request(path, method: "POST")
    req.setValue("application/json", forHTTPHeaderField: "content-type")
    req.httpBody = try JSONSerialization.data(withJSONObject: json)
    return try await send(req)
  }

  /** multipart/form-data with plain fields and one file. */
  static func upload(
    _ path: String, fields: [String: String] = [:], file: Data, name: String, type: String
  ) async throws -> JSON {
    var req = try request(path, method: "POST")
    let boundary = "ft-\(UUID().uuidString)"
    req.setValue("multipart/form-data; boundary=\(boundary)", forHTTPHeaderField: "content-type")
    var body = Data()
    func add(_ s: String) { body.append(s.data(using: .utf8)!) }
    for (k, v) in fields {
      add("--\(boundary)\r\nContent-Disposition: form-data; name=\"\(k)\"\r\n\r\n\(v)\r\n")
    }
    add("--\(boundary)\r\nContent-Disposition: form-data; name=\"file\"; filename=\"\(name)\"\r\n")
    add("Content-Type: \(type)\r\n\r\n")
    body.append(file)
    add("\r\n--\(boundary)--\r\n")
    req.httpBody = body
    return try await send(req)
  }

  /**
   Creates a transaction (`body` as the API takes it), local first: it's
   written to the App Group inbox (`IntentInbox`) before it's sent, so the
   app shows it the moment it's opened (it queues the inbox in its outbox
   under the same `clientId`, which the API dedupes) and sends it itself
   when this couldn't. The widgets get it at once too. Returns the saved id,
   or nil when offline and `offline` allows keeping it for the app.
   */
  static func addTransaction(
    _ body: JSON, category: SnapshotCategory, offline: Bool = false
  ) async throws -> Int? {
    var json = body
    let clientId = UUID().uuidString.lowercased()
    json["clientId"] = clientId
    IntentInbox.add(json)
    let saved: JSON
    do {
      saved = try await post("/transactions", json: json)
    } catch let error as URLError {
      guard offline else {
        IntentInbox.remove(clientId)
        throw error
      }
      showOnWidgets(body, paise: body["amount"] as? Int ?? 0, id: 0, category: category)
      return nil
    } catch {
      IntentInbox.remove(clientId)
      throw error
    }
    let id = saved["id"] as? Int ?? 0
    // The stored amount is INR (a USD bill is converted by the server).
    showOnWidgets(body, paise: saved["amount"] as? Int ?? (body["amount"] as? Int ?? 0), id: id, category: category)
    return id
  }

  /** Adds a new entry to the widget snapshot until the app refreshes it. */
  private static func showOnWidgets(_ body: JSON, paise: Int, id: Int, category: SnapshotCategory) {
    let type = body["type"] as? String ?? "debit"
    let date = body["date"] as? String ?? FT.today()
    if var s = Snapshot.load() {
      let thisMonth = date.prefix(7) == FT.today().prefix(7)
      if type == "debit" {
        if thisMonth { s.spent += paise }
        if date == FT.today() {
          s.today = s.spentToday + paise
          s.todayDate = FT.today()
        }
      } else if thisMonth {
        s.income += paise
      }
      if let balance = s.balance { s.balance = balance + (type == "debit" ? -paise : paise) }
      s.count += 1
      let note = body["note"] as? String
      s.recent.insert(
        SnapshotTxn(
          id: id, title: (note?.isEmpty == false ? note : nil) ?? category.name,
          category: category.name, amount: paise, type: type, date: date, color: category.color),
        at: 0)
      s.recent = Array(s.recent.prefix(8))
      s.save()
    }
    WidgetCenter.shared.reloadAllTimelines()
  }
}

/**
 Transactions an intent logged, waiting for the app (`useIntentInbox` in
 src/lib/shared.ts): a JSON array of API bodies, each with its `clientId`,
 under `intentTxns` in the App Group. The app moves them into its outbox
 and takes them off this list.
 */
enum IntentInbox {
  static let key = "intentTxns"

  static func all() -> [Api.JSON] {
    guard let text = FT.defaults?.string(forKey: key), let data = text.data(using: .utf8),
      let list = (try? JSONSerialization.jsonObject(with: data)) as? [Api.JSON]
    else { return [] }
    return list
  }

  private static func save(_ list: [Api.JSON]) {
    guard let data = try? JSONSerialization.data(withJSONObject: list),
      let text = String(data: data, encoding: .utf8)
    else { return }
    FT.defaults?.set(text, forKey: key)
  }

  static func add(_ body: Api.JSON) { save(all() + [body]) }

  static func remove(_ clientId: String) {
    save(all().filter { $0["clientId"] as? String != clientId })
  }
}

/** A photo as a JPEG the API accepts (iPhone photos are HEIC): upright,
 longest side 2560 px, quality 0.85. ImageIO decodes straight to that size,
 so a 48 MP photo fits in an extension's small memory budget. */
func receiptJPEG(_ data: Data) -> Data? {
  guard let source = CGImageSourceCreateWithData(data as CFData, nil),
    let image = CGImageSourceCreateThumbnailAtIndex(
      source, 0,
      [
        kCGImageSourceCreateThumbnailFromImageAlways: true,
        kCGImageSourceCreateThumbnailWithTransform: true,
        kCGImageSourceThumbnailMaxPixelSize: 2560,
      ] as CFDictionary)
  else { return nil }
  let out = NSMutableData()
  guard let dest = CGImageDestinationCreateWithData(out, UTType.jpeg.identifier as CFString, 1, nil)
  else { return nil }
  CGImageDestinationAddImage(dest, image, [kCGImageDestinationLossyCompressionQuality: 0.85] as CFDictionary)
  return CGImageDestinationFinalize(dest) ? out as Data : nil
}
