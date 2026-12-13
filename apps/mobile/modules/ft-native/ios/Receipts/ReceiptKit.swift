import CoreImage
import CoreImage.CIFilterBuiltins
import Foundation
import PhotosUI
import UIKit
import UniformTypeIdentifiers
import Vision
import VisionKit

#if canImport(FoundationModels)
  import FoundationModels
#endif

/**
 On-device receipt reading for the scan screen (`src/app/scan.tsx`):

 - `DocumentCamera`: VisionKit's document camera (finds the paper's edges,
   flattens it, fixes the light). A long receipt shot as several pages is
   stitched top to bottom into one image.
 - `PhotoPicker`: the system photo picker (out of process, no permission).
 - `ReceiptImage.prepare`: any photo → upright JPEG, longest side ≤ 2560,
   saved under Documents/receipts so it survives until it is uploaded.
 - `ReceiptOCR.read`: Vision text recognition → words with normalised boxes
   [left, top, right, bottom] (top-left origin), the shape Document AI gives
   the server, so the shared parser `lib/utils/receipt.ts` reads both.
   iOS 26+: `RecognizeDocumentsRequest` (document layout aware), else
   `RecognizeTextRequest`.
 - `ReceiptCrop`: where the paper is (Vision's document segmentation, else
   its rectangle finder) and the flattening of any four corners into an
   upright photo (Core Image perspective correction), for the crop editor
   and the auto-crop after a scan.
 - `ReceiptAI`: Apple Intelligence's on-device model (iOS 26+) reads the
   receipt's text once more for the shop, total, date and category. The app
   checks its answer against the words before using any of it.
 */

// MARK: - Images

enum ReceiptImage {
  static let maxSide: CGFloat = 2560

  static var folder: URL {
    let dir = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
      .appendingPathComponent("receipts", isDirectory: true)
    try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
    return dir
  }

  /** Redraws upright (EXIF orientation applied), scaled down, as JPEG. */
  static func save(_ image: UIImage) throws -> [String: Any] {
    let size = image.size
    let scale = min(1, maxSide / max(size.width, size.height, 1))
    let target = CGSize(
      width: (size.width * scale).rounded(), height: (size.height * scale).rounded())
    let format = UIGraphicsImageRendererFormat()
    format.scale = 1
    format.opaque = true
    let upright = UIGraphicsImageRenderer(size: target, format: format).image { _ in
      image.draw(in: CGRect(origin: .zero, size: target))
    }
    guard let data = upright.jpegData(compressionQuality: 0.85) else {
      throw ReceiptError.image
    }
    let url = folder.appendingPathComponent("\(UUID().uuidString).jpg")
    try data.write(to: url, options: .atomic)
    return [
      "uri": url.absoluteString,
      "width": Int(target.width),
      "height": Int(target.height),
      "size": data.count,
    ]
  }

  /** A saved photo's file now. The app's container folder can move (an
   update, a reinstall), so a stored path is found again by its name. */
  static func resolve(_ uri: String) -> URL? {
    guard let url = URL(string: uri) else { return nil }
    if FileManager.default.fileExists(atPath: url.path) { return url }
    let moved = folder.appendingPathComponent(url.lastPathComponent)
    return FileManager.default.fileExists(atPath: moved.path) ? moved : nil
  }

  static func prepare(_ uri: String) throws -> [String: Any] {
    guard let url = URL(string: uri), let image = UIImage(contentsOfFile: url.path) else {
      throw ReceiptError.image
    }
    return try save(image)
  }

  /** Pages of one long receipt, one under the other at the same width. */
  static func stitch(_ pages: [UIImage]) -> UIImage? {
    guard let first = pages.first else { return nil }
    if pages.count == 1 { return first }
    let width = min(pages.map(\.size.width).max() ?? first.size.width, maxSide)
    let heights = pages.map { $0.size.height * width / max($0.size.width, 1) }
    let format = UIGraphicsImageRendererFormat()
    format.scale = 1
    format.opaque = true
    return UIGraphicsImageRenderer(
      size: CGSize(width: width, height: heights.reduce(0, +)), format: format
    ).image { _ in
      var y: CGFloat = 0
      for (i, page) in pages.enumerated() {
        page.draw(in: CGRect(x: 0, y: y, width: width, height: heights[i]))
        y += heights[i]
      }
    }
  }

  /** Deletes every saved receipt photo except `keep` (still queued). */
  static func sweep(keep: [String]) {
    let kept = Set(keep.compactMap { URL(string: $0)?.lastPathComponent })
    let files =
      (try? FileManager.default.contentsOfDirectory(
        at: folder, includingPropertiesForKeys: nil)) ?? []
    for file in files where !kept.contains(file.lastPathComponent) {
      try? FileManager.default.removeItem(at: file)
    }
  }

  static func remove(_ uri: String) {
    guard let url = resolve(uri), url.path.hasPrefix(folder.path) else { return }
    try? FileManager.default.removeItem(at: url)
  }
}

enum ReceiptError: Error, LocalizedError {
  case image
  case unsupported
  case busy

  var errorDescription: String? {
    switch self {
    case .image: return "Couldn't open that photo"
    case .unsupported: return "This device can't scan documents"
    case .busy: return "A scan is already open"
    }
  }
}

// MARK: - Document camera

final class DocumentCamera: NSObject, VNDocumentCameraViewControllerDelegate {
  private var done: ((Result<UIImage?, Error>) -> Void)?
  private var retained: DocumentCamera?

  static var isSupported: Bool { VNDocumentCameraViewController.isSupported }

  /** Calls back with the stitched pages, or nil when cancelled. */
  static func present(
    from host: UIViewController, _ done: @escaping (Result<UIImage?, Error>) -> Void
  ) {
    guard isSupported else { return done(.failure(ReceiptError.unsupported)) }
    let camera = DocumentCamera()
    camera.done = done
    camera.retained = camera
    let vc = VNDocumentCameraViewController()
    vc.delegate = camera
    host.present(vc, animated: true)
  }

  private func finish(_ vc: UIViewController, _ result: Result<UIImage?, Error>) {
    vc.dismiss(animated: true) {
      self.done?(result)
      self.done = nil
      self.retained = nil
    }
  }

  func documentCameraViewController(
    _ controller: VNDocumentCameraViewController, didFinishWith scan: VNDocumentCameraScan
  ) {
    let pages = (0..<min(scan.pageCount, 4)).map { scan.imageOfPage(at: $0) }
    finish(controller, .success(ReceiptImage.stitch(pages)))
  }

  func documentCameraViewControllerDidCancel(_ controller: VNDocumentCameraViewController) {
    finish(controller, .success(nil))
  }

  func documentCameraViewController(
    _ controller: VNDocumentCameraViewController, didFailWithError error: Error
  ) {
    finish(controller, .failure(error))
  }
}

// MARK: - Photo picker

final class PhotoPicker: NSObject, PHPickerViewControllerDelegate {
  private var done: ((Result<UIImage?, Error>) -> Void)?
  private var retained: PhotoPicker?

  static func present(
    from host: UIViewController, _ done: @escaping (Result<UIImage?, Error>) -> Void
  ) {
    var config = PHPickerConfiguration()
    config.filter = .images
    config.selectionLimit = 1
    let picker = PhotoPicker()
    picker.done = done
    picker.retained = picker
    let vc = PHPickerViewController(configuration: config)
    vc.delegate = picker
    host.present(vc, animated: true)
  }

  func picker(_ picker: PHPickerViewController, didFinishPicking results: [PHPickerResult]) {
    let finish: (Result<UIImage?, Error>) -> Void = { result in
      DispatchQueue.main.async {
        picker.dismiss(animated: true) {
          self.done?(result)
          self.done = nil
          self.retained = nil
        }
      }
    }
    guard let provider = results.first?.itemProvider else { return finish(.success(nil)) }
    // Data, not UIImage: HEIC and every other format UIImage can decode.
    provider.loadDataRepresentation(forTypeIdentifier: UTType.image.identifier) { data, error in
      if let data, let image = UIImage(data: data) {
        finish(.success(image))
      } else {
        finish(.failure(error ?? ReceiptError.image))
      }
    }
  }
}

// MARK: - Files picker

/// UIDocumentPicker for a bill kept in Files: PDFs are copied as they are
/// (named `<uuid>--<their name>.pdf`, like a PDF shared in), images are
/// redrawn upright like a picked photo.
final class FilePicker: NSObject, UIDocumentPickerDelegate {
  static let maxPdfBytes = 10 * 1024 * 1024
  private var done: ((Result<[String: Any]?, Error>) -> Void)?
  private var retained: FilePicker?

  static func present(
    from host: UIViewController,
    _ done: @escaping (Result<[String: Any]?, Error>) -> Void
  ) {
    let picker = FilePicker()
    picker.done = done
    picker.retained = picker
    let vc = UIDocumentPickerViewController(
      forOpeningContentTypes: [.pdf, .image], asCopy: true)
    vc.allowsMultipleSelection = false
    vc.delegate = picker
    host.present(vc, animated: true)
  }

  private func finish(_ result: Result<[String: Any]?, Error>) {
    done?(result)
    done = nil
    retained = nil
  }

  func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) {
    finish(.success(nil))
  }

  func documentPicker(
    _ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]
  ) {
    guard let url = urls.first else { return finish(.success(nil)) }
    DispatchQueue.global(qos: .userInitiated).async {
      let result: Result<[String: Any]?, Error> = Result {
        if UTType(filenameExtension: url.pathExtension)?.conforms(to: .pdf) == true {
          return try Self.copyPdf(url)
        }
        guard let image = UIImage(contentsOfFile: url.path) else { throw ReceiptError.image }
        return try ReceiptImage.save(image)
      }
      try? FileManager.default.removeItem(at: url)
      DispatchQueue.main.async { self.finish(result) }
    }
  }

  private static func copyPdf(_ url: URL) throws -> [String: Any] {
    let size = (try? url.resourceValues(forKeys: [.fileSizeKey]).fileSize) ?? 0
    if size > maxPdfBytes { throw FileError.tooBig }
    let base = url.deletingPathExtension().lastPathComponent
      .components(separatedBy: CharacterSet.alphanumerics.union(.init(charactersIn: "_-")).inverted)
      .filter { !$0.isEmpty }.joined(separator: "_")
    let name = "\(UUID().uuidString)--\(base.isEmpty ? "Receipt" : String(base.prefix(60))).pdf"
    let out = ReceiptImage.folder.appendingPathComponent(name)
    try FileManager.default.copyItem(at: url, to: out)
    return ["uri": out.absoluteString, "width": 0, "height": 0, "size": size]
  }

  enum FileError: Error, LocalizedError {
    case tooBig
    var errorDescription: String? { "That PDF is over 10 MB, the most an entry can attach." }
  }
}

// MARK: - OCR

enum ReceiptOCR {
  /** Every word with its box; `line` groups the words Vision read as one line. */
  static func read(_ uri: String) async throws -> [String: Any] {
    guard let url = URL(string: uri), let image = UIImage(contentsOfFile: url.path),
      let cg = image.cgImage
    else { throw ReceiptError.image }

    var lines: [RecognizedTextObservation] = []
    var engine = "text"
    if #available(iOS 26.0, *) {
      var request = RecognizeDocumentsRequest()
      request.textRecognitionOptions.useLanguageCorrection = true
      request.barcodeDetectionOptions.enabled = false
      if let docs = try? await request.perform(on: cg, orientation: nil) {
        lines = docs.flatMap { $0.document.text.lines }
        engine = "documents"
      }
    }
    if lines.isEmpty {
      var request = RecognizeTextRequest()
      request.recognitionLevel = .accurate
      request.usesLanguageCorrection = true
      lines = try await request.perform(on: cg, orientation: nil)
      engine = "text"
    }

    var words: [[String: Any]] = []
    for (index, line) in lines.enumerated() {
      guard let text = line.topCandidates(1).first else { continue }
      let s = text.string
      var i = s.startIndex
      while i < s.endIndex {
        guard let start = s[i...].firstIndex(where: { !$0.isWhitespace }) else { break }
        let end = s[start...].firstIndex(where: { $0.isWhitespace }) ?? s.endIndex
        let range = start..<end
        if let quad = text.boundingBox(for: range) {
          words.append([
            "text": String(s[range]),
            "box": box(quad.topLeft, quad.topRight, quad.bottomRight, quad.bottomLeft),
            "line": index,
          ])
        }
        i = end
      }
    }
    return [
      "width": cg.width,
      "height": cg.height,
      "words": words,
      "engine": engine,
    ]
  }

  /** Vision's lower-left origin → [left, top, right, bottom], top-left origin. */
  private static func box(_ pts: NormalizedPoint...) -> [Double] {
    let xs = pts.map { Double($0.x) }
    let ys = pts.map { Double($0.y) }
    let clamp = { (v: Double) in min(1, max(0, v)) }
    return [
      clamp(xs.min() ?? 0), clamp(1 - (ys.max() ?? 0)),
      clamp(xs.max() ?? 0), clamp(1 - (ys.min() ?? 0)),
    ]
  }
}

// MARK: - Crop

enum ReceiptCrop {
  private static let context = CIContext(options: [.useSoftwareRenderer: false])

  /** The paper's corners [tlx, tly, trx, try, brx, bry, blx, bly] (0–1,
   top-left origin, clockwise from top-left), or nil when none is found. */
  static func detect(_ uri: String) -> [Double]? {
    guard let url = ReceiptImage.resolve(uri), let image = UIImage(contentsOfFile: url.path),
      let cg = image.cgImage
    else { return nil }
    let handler = VNImageRequestHandler(cgImage: cg, orientation: .up)

    let doc = VNDetectDocumentSegmentationRequest()
    if (try? handler.perform([doc])) != nil,
      let r = doc.results?.first, r.confidence >= 0.5
    {
      return corners(r)
    }
    let rect = VNDetectRectanglesRequest()
    rect.maximumObservations = 1
    rect.minimumSize = 0.2
    rect.minimumConfidence = 0.6
    rect.minimumAspectRatio = 0.1
    rect.quadratureTolerance = 30
    if (try? handler.perform([rect])) != nil, let r = rect.results?.first {
      return corners(r)
    }
    return nil
  }

  /** Quarter turns clockwise that make the photo upright (0 when it
   already is): text is read quickly at each turn and the turn where the
   most text is read with confidence wins, only when clearly ahead. */
  static func uprightTurns(_ uri: String) -> Int {
    guard let url = ReceiptImage.resolve(uri), let image = UIImage(contentsOfFile: url.path),
      let full = image.cgImage
    else { return 0 }
    let cg = small(full, side: 1280) ?? full
    let orientations: [CGImagePropertyOrientation] = [.up, .right, .down, .left]
    var scores: [Double] = []
    for o in orientations {
      let req = VNRecognizeTextRequest()
      req.recognitionLevel = .fast
      req.usesLanguageCorrection = false
      try? VNImageRequestHandler(cgImage: cg, orientation: o).perform([req])
      let score = (req.results ?? []).reduce(0.0) { acc, obs in
        guard let c = obs.topCandidates(1).first else { return acc }
        let n = c.string.filter { $0.isLetter || $0.isNumber }.count
        return acc + Double(n) * Double(c.confidence)
      }
      scores.append(score)
    }
    guard let best = scores.indices.max(by: { scores[$0] < scores[$1] }) else { return 0 }
    return best != 0 && scores[best] >= 20 && scores[best] > scores[0] * 1.6 ? best : 0
  }

  private static func small(_ cg: CGImage, side: CGFloat) -> CGImage? {
    let k = side / CGFloat(max(cg.width, cg.height))
    if k >= 1 { return cg }
    let w = Int(CGFloat(cg.width) * k)
    let h = Int(CGFloat(cg.height) * k)
    guard
      let ctx = CGContext(
        data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: 0,
        space: CGColorSpaceCreateDeviceRGB(),
        bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)
    else { return nil }
    ctx.interpolationQuality = .medium
    ctx.draw(cg, in: CGRect(x: 0, y: 0, width: w, height: h))
    return ctx.makeImage()
  }

  private static func corners(_ r: VNRectangleObservation) -> [Double] {
    [r.topLeft, r.topRight, r.bottomRight, r.bottomLeft].flatMap {
      [min(1, max(0, Double($0.x))), min(1, max(0, 1 - Double($0.y)))]
    }
  }

  /** The photo turned `turns` quarter turns clockwise, then the four corners
   (0–1 on the turned photo, clockwise from top-left) flattened into an
   upright rectangle and saved like any receipt photo. */
  static func crop(_ uri: String, quad: [Double], turns: Int) throws -> [String: Any] {
    guard quad.count == 8, let url = ReceiptImage.resolve(uri),
      let image = UIImage(contentsOfFile: url.path), let cg = image.cgImage
    else { throw ReceiptError.image }
    let orientations: [CGImagePropertyOrientation] = [.up, .right, .down, .left]
    var ci = CIImage(cgImage: cg).oriented(orientations[((turns % 4) + 4) % 4])
    ci = ci.transformed(
      by: CGAffineTransform(translationX: -ci.extent.minX, y: -ci.extent.minY))
    let w = ci.extent.width
    let h = ci.extent.height
    // Core Image's origin is the bottom-left.
    let pt = { (i: Int) in CGPoint(x: quad[i * 2] * w, y: (1 - quad[i * 2 + 1]) * h) }
    let filter = CIFilter.perspectiveCorrection()
    filter.inputImage = ci
    filter.topLeft = pt(0)
    filter.topRight = pt(1)
    filter.bottomRight = pt(2)
    filter.bottomLeft = pt(3)
    guard var out = filter.outputImage else { throw ReceiptError.image }
    out = out.transformed(
      by: CGAffineTransform(translationX: -out.extent.minX, y: -out.extent.minY))
    guard out.extent.width >= 8, out.extent.height >= 8,
      let flat = context.createCGImage(out, from: out.extent)
    else { throw ReceiptError.image }
    return try ReceiptImage.save(UIImage(cgImage: flat))
  }
}

// MARK: - Apple Intelligence

#if canImport(FoundationModels)
  @available(iOS 26.0, *)
  @Generable
  struct AIReceipt {
    @Guide(
      description:
        "The shop, restaurant or company that issued the receipt, as printed near the top, without address or tax ids. Empty when unclear."
    )
    var merchant: String

    @Guide(
      description:
        "The final amount the customer paid (grand total, net payable, amount paid), copied from the text: digits with an optional decimal point, like 1234.50. Not a subtotal, tax, discount or change. Empty when unclear."
    )
    var total: String

    @Guide(
      description:
        "The receipt's date as yyyy-MM-dd. Indian receipts write the day first (04/12/26 is 2026-12-04). Empty when no date is printed."
    )
    var date: String

    @Guide(
      description:
        "Exactly one name from the category list that best fits what was bought; empty when none fits."
    )
    var category: String

    @Guide(description: "Up to six things bought, short names in Title Case.", .maximumCount(6))
    var items: [String]

    @Guide(description: "True only when this is a refund or money received, not a purchase.")
    var isRefund: Bool
  }
#endif

enum ReceiptAI {
  /** available, deviceNotEligible, appleIntelligenceNotEnabled, modelNotReady or unsupported. */
  static var status: String {
    #if canImport(FoundationModels)
      if #available(iOS 26.0, *) {
        switch SystemLanguageModel.default.availability {
        case .available: return "available"
        case .unavailable(.deviceNotEligible): return "deviceNotEligible"
        case .unavailable(.appleIntelligenceNotEnabled): return "appleIntelligenceNotEnabled"
        case .unavailable(.modelNotReady): return "modelNotReady"
        case .unavailable: return "unsupported"
        }
      }
    #endif
    return "unsupported"
  }

  private static let instructions = """
    You read photos of shop receipts and bills, mostly from India, for a personal finance app. \
    You get the receipt's text line by line as read by OCR (it can contain mistakes, and ₹ is \
    sometimes read as 7 or Rs). Answer only from what is printed; never invent a value. \
    Amounts are in rupees unless a $ shows.
    """

  /** A prewarmed `LanguageModelSession` (typed Any: stored properties can't be iOS 26-only). */
  private static var warm: Any?

  /** Loads the model while the user is still pointing the camera. */
  static func prewarm() {
    #if canImport(FoundationModels)
      if #available(iOS 26.0, *), status == "available" {
        let session = LanguageModelSession(instructions: instructions)
        session.prewarm()
        warm = session
      }
    #endif
  }

  /** `input` is JSON: { text, categories: [String], today }. Returns JSON. */
  static func read(_ input: String) async throws -> String? {
    #if canImport(FoundationModels)
      if #available(iOS 26.0, *), status == "available" {
        struct Input: Decodable {
          let text: String
          let categories: [String]
          let today: String
        }
        let req = try JSONDecoder().decode(Input.self, from: Data(input.utf8))
        let session =
          (warm as? LanguageModelSession) ?? LanguageModelSession(instructions: instructions)
        warm = nil
        // The model's context is small: long receipts keep the top and the
        // bottom, where the shop, the date and the totals are.
        var text = req.text
        if text.count > 3000 {
          text = String(text.prefix(1200)) + "\n…\n" + String(text.suffix(1800))
        }
        let prompt = """
          Today is \(req.today).
          Category list: \(req.categories.joined(separator: ", "))

          Receipt text:
          \(text)
          """
        var options = GenerationOptions()
        options.temperature = 0
        let res = try await session.respond(
          to: prompt, generating: AIReceipt.self, options: options)
        let r = res.content
        let out: [String: Any] = [
          "merchant": r.merchant, "total": r.total, "date": r.date,
          "category": r.category, "items": r.items, "isRefund": r.isRefund,
        ]
        let data = try JSONSerialization.data(withJSONObject: out)
        return String(data: data, encoding: .utf8)
      }
    #endif
    return nil
  }
}
