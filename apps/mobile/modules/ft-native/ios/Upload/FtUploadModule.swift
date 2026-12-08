import ExpoModulesCore
import Foundation

/// File uploads straight from disk. JS: `FtUpload` (src/upload.ts). iPhone
/// only (Android uploads through expo-file-system for now).
public class FtUploadModule: Module {
  public func definition() -> ModuleDefinition {
    Name("FtUpload")

    AsyncFunction("uploadFile") {
      (url: String, headers: [String: String], fields: [String: String], fileUri: String,
        fileName: String, mimeType: String) -> [String: Any] in
      try await Upload.send(
        url: url, headers: headers, fields: fields, fileUri: fileUri,
        fileName: fileName, mimeType: mimeType)
    }
  }
}

/** multipart/form-data POST of one file plus plain fields, straight from
 disk (React Native's fetch can't send `{ uri }` file parts here). Resolves
 with the status and body; a thrown error means no answer (offline). */
enum Upload {
  static func send(
    url: String, headers: [String: String], fields: [String: String],
    fileUri: String, fileName: String, mimeType: String
  ) async throws -> [String: Any] {
    guard let target = URL(string: url) else { throw ReceiptError.image }
    // Gone (e.g. deleted by iOS): a refusal, not "offline", so it isn't retried forever.
    guard let file = ReceiptImage.resolve(fileUri) else {
      return ["status": 410, "body": "{\"message\":\"The receipt photo is no longer on this iPhone\"}"]
    }
    let data = try Data(contentsOf: file)
    let boundary = "ft-\(UUID().uuidString)"
    var body = Data()
    for (k, v) in fields {
      body.append(Data("--\(boundary)\r\nContent-Disposition: form-data; name=\"\(k)\"\r\n\r\n\(v)\r\n".utf8))
    }
    body.append(Data("--\(boundary)\r\nContent-Disposition: form-data; name=\"file\"; filename=\"\(fileName)\"\r\nContent-Type: \(mimeType)\r\n\r\n".utf8))
    body.append(data)
    body.append(Data("\r\n--\(boundary)--\r\n".utf8))
    var req = URLRequest(url: target, timeoutInterval: 60)
    req.httpMethod = "POST"
    for (k, v) in headers { req.setValue(v, forHTTPHeaderField: k) }
    req.setValue("multipart/form-data; boundary=\(boundary)", forHTTPHeaderField: "content-type")
    let (respData, resp) = try await URLSession.shared.upload(for: req, from: body)
    return [
      "status": (resp as? HTTPURLResponse)?.statusCode ?? 0,
      "body": String(data: respData, encoding: .utf8) ?? "",
    ]
  }
}

