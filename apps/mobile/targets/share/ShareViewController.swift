import ImageIO
import UIKit
import UniformTypeIdentifiers

/**
 The share sheet's "SpentOwl": copies what was shared into the App Group
 (`SharedReceipts/`), leaves its name under `sharedReceipt` for the app
 (`src/lib/share-in.ts`), then opens the app. The best thing in the share
 wins: a photo (read like a scanned receipt), else a PDF (attached to a new
 entry), else text or a link (a bank SMS, a payment message: fills in a new
 entry). Nothing is sent from here.
 */
class ShareViewController: UIViewController {
  private let appGroup = "group.lol.u4.ft"
  private let pendingKey = "sharedReceipt"
  private let folder = "SharedReceipts"
  /** Wakes the app; `+native-intent.tsx` keeps it on the screen it was on. */
  private let openURL = URL(string: "financetracker://shared-receipt")!
  /** The API's per-file limit (attachment-service.ts MAX_ATTACHMENT_BYTES). */
  private let maxPdfBytes = 10 * 1024 * 1024
  /** A payment message is short; a whole article isn't needed. */
  private let maxText = 4000

  private let label = UILabel()
  private let spinner = UIActivityIndicatorView(style: .medium)

  override func viewDidLoad() {
    super.viewDidLoad()
    view.backgroundColor = .systemBackground
    label.text = "Opening SpentOwl…"
    label.font = .preferredFont(forTextStyle: .headline)
    label.textAlignment = .center
    label.numberOfLines = 0
    let stack = UIStackView(arrangedSubviews: [spinner, label])
    stack.axis = .vertical
    stack.alignment = .center
    stack.spacing = 12
    stack.translatesAutoresizingMaskIntoConstraints = false
    view.addSubview(stack)
    NSLayoutConstraint.activate([
      stack.centerXAnchor.constraint(equalTo: view.centerXAnchor),
      stack.centerYAnchor.constraint(equalTo: view.centerYAnchor),
      // Both edges, or the stack shrinks to its narrowest and the
      // multi-line label wraps a few letters per line.
      stack.leadingAnchor.constraint(equalTo: view.leadingAnchor, constant: 24),
      stack.trailingAnchor.constraint(equalTo: view.trailingAnchor, constant: -24),
    ])
    spinner.startAnimating()
  }

  override func viewDidAppear(_ animated: Bool) {
    super.viewDidAppear(animated)
    Task { await handle() }
  }

  @MainActor
  private func handle() async {
    let providers = self.providers()
    var name: String?
    var problem = "Share a photo, PDF or text of the payment to add it."
    // A share can hold several photos, and one that can't be read (a preview
    // icon): the first that opens is the receipt.
    for provider in providers where name == nil && has(provider, .image) {
      problem = "Couldn't read that photo."
      name = await savePhoto(provider)
    }
    // Files and mail apps can share a file without saying what it is.
    for provider in providers where name == nil && has(provider, .fileURL) {
      name = await saveFile(provider)
    }
    for provider in providers where name == nil && has(provider, .pdf) {
      switch await savePdf(provider) {
      case .saved(let saved): name = saved
      case .tooBig: return fail("That PDF is over 10 MB, the most an entry can attach.")
      case .failed: problem = "Couldn't read that PDF."
      }
    }
    if name == nil { name = await saveText(providers) }
    guard let name else { return fail(problem) }
    UserDefaults(suiteName: appGroup)?.set(name, forKey: pendingKey)
    if open(openURL) {
      done()
    } else {
      // The app picks it up the next time it's opened.
      spinner.stopAnimating()
      label.text = "Open SpentOwl to add this receipt."
      try? await Task.sleep(for: .seconds(1.5))
      done()
    }
  }

  private func providers() -> [NSItemProvider] {
    let items = (extensionContext?.inputItems as? [NSExtensionItem]) ?? []
    return items.flatMap { $0.attachments ?? [] }
  }

  private func has(_ provider: NSItemProvider, _ type: UTType) -> Bool {
    provider.hasItemConformingToTypeIdentifier(type.identifier)
  }

  /** A fresh, empty `SharedReceipts/` (one pending file at a time). */
  private func sharedFolder() -> URL? {
    guard
      let dir = FileManager.default
        .containerURL(forSecurityApplicationGroupIdentifier: appGroup)?
        .appendingPathComponent(folder, isDirectory: true)
    else { return nil }
    try? FileManager.default.removeItem(at: dir)
    try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
    return dir
  }

  private enum PdfResult { case saved(String), tooBig, failed }

  /** The PDF as `<uuid>--<its name>.pdf` (the app shows the name). */
  private func savePdf(_ provider: NSItemProvider) async -> PdfResult {
    guard let dir = sharedFolder() else { return .failed }
    let suggested = provider.suggestedName
    return await withCheckedContinuation { cont in
      _ = provider.loadFileRepresentation(forTypeIdentifier: UTType.pdf.identifier) { url, _ in
        // `url` is deleted when this returns, so copy it now.
        guard let url else { return cont.resume(returning: .failed) }
        cont.resume(returning: self.copyPdf(url, named: suggested, into: dir))
      }
    }
  }

  private func copyPdf(_ url: URL, named suggested: String?, into dir: URL) -> PdfResult {
    let size = (try? url.resourceValues(forKeys: [.fileSizeKey]).fileSize) ?? 0
    if size > maxPdfBytes { return .tooBig }
    var base = suggested ?? url.deletingPathExtension().lastPathComponent
    if base.lowercased().hasSuffix(".pdf") { base = String(base.dropLast(4)) }
    base = base.replacingOccurrences(
      of: "[^A-Za-z0-9_-]+", with: "_", options: .regularExpression)
    base = String(base.trimmingCharacters(in: CharacterSet(charactersIn: "_")).prefix(60))
    if base.isEmpty { base = "Receipt" }
    let name = "\(UUID().uuidString)--\(base).pdf"
    let ok = (try? FileManager.default.copyItem(at: url, to: dir.appendingPathComponent(name))) != nil
    return ok ? .saved(name) : .failed
  }

  /** The photo as a file in the App Group; its file name, or nil. Apps hand
   photos over in different ways: a file, raw bytes, or a `UIImage` object
   (payment apps drawing their receipt), which arrives as an archive rather
   than a picture. Only something that opens as a picture is kept. */
  private func savePhoto(_ provider: NSItemProvider) async -> String? {
    guard let dir = sharedFolder() else { return nil }
    // The file as shared (HEIC/JPEG/PNG), without decoding it here: a large
    // photo decoded would go past a share extension's memory limit.
    if let name = await copyPhoto(provider, into: dir) { return name }
    if let image = await loadImage(provider), let name = write(image, into: dir) { return name }
    return await loadItem(provider, into: dir)
  }

  /** Whether a file is a picture the app can open (reads the header only). */
  private func isPicture(_ url: URL) -> Bool {
    guard let source = CGImageSourceCreateWithURL(url as CFURL, nil) else { return false }
    return CGImageSourceGetCount(source) > 0
      && CGImageSourceCopyPropertiesAtIndex(source, 0, nil) != nil
  }

  private func isPicture(_ data: Data) -> Bool {
    guard let source = CGImageSourceCreateWithData(data as CFData, nil) else { return false }
    return CGImageSourceGetCount(source) > 0
      && CGImageSourceCopyPropertiesAtIndex(source, 0, nil) != nil
  }

  private func copyPhoto(_ provider: NSItemProvider, into dir: URL) async -> String? {
    await withCheckedContinuation { cont in
      _ = provider.loadFileRepresentation(forTypeIdentifier: UTType.image.identifier) { url, _ in
        // `url` is deleted when this returns, so copy it now.
        guard let url else { return cont.resume(returning: nil) }
        cont.resume(returning: self.copyPicture(url, into: dir))
      }
    }
  }

  private func copyPicture(_ url: URL, into dir: URL) -> String? {
    guard isPicture(url) else { return nil }
    // The app takes a plain name (letters and digits) only.
    let ext = url.pathExtension.lowercased().filter { $0.isASCII && ($0.isLetter || $0.isNumber) }
    let name = UUID().uuidString + "." + (ext.isEmpty ? "jpg" : ext)
    let ok = (try? FileManager.default.copyItem(at: url, to: dir.appendingPathComponent(name))) != nil
    return ok ? name : nil
  }

  private func loadImage(_ provider: NSItemProvider) async -> UIImage? {
    guard provider.canLoadObject(ofClass: UIImage.self) else { return nil }
    return await withCheckedContinuation { cont in
      _ = provider.loadObject(ofClass: UIImage.self) { obj, _ in
        cont.resume(returning: obj as? UIImage)
      }
    }
  }

  /** The older hand-over: the item itself, as an image, bytes or a file. */
  private func loadItem(_ provider: NSItemProvider, into dir: URL) async -> String? {
    await withCheckedContinuation { cont in
      provider.loadItem(forTypeIdentifier: UTType.image.identifier, options: nil) { item, _ in
        switch item {
        case let image as UIImage:
          cont.resume(returning: self.write(image, into: dir))
        case let url as URL:
          let open = url.startAccessingSecurityScopedResource()
          defer { if open { url.stopAccessingSecurityScopedResource() } }
          cont.resume(returning: self.copyPicture(url, into: dir))
        case let data as Data:
          cont.resume(returning: self.write(data, into: dir))
        default:
          cont.resume(returning: nil)
        }
      }
    }
  }

  /** Raw picture bytes as they are, or an archived `UIImage`. */
  private func write(_ data: Data, into dir: URL) -> String? {
    if isPicture(data) {
      let name = UUID().uuidString + ".jpg"
      return (try? data.write(to: dir.appendingPathComponent(name))) != nil ? name : nil
    }
    guard let image = try? NSKeyedUnarchiver.unarchivedObject(ofClass: UIImage.self, from: data)
    else { return nil }
    return write(image, into: dir)
  }

  private func write(_ image: UIImage, into dir: URL) -> String? {
    guard let data = image.jpegData(compressionQuality: 0.9) else { return nil }
    let name = UUID().uuidString + ".jpg"
    return (try? data.write(to: dir.appendingPathComponent(name))) != nil ? name : nil
  }

  /** A file shared only as a file link: a picture or a PDF, by its content. */
  private func saveFile(_ provider: NSItemProvider) async -> String? {
    guard let dir = sharedFolder() else { return nil }
    return await withCheckedContinuation { cont in
      provider.loadItem(forTypeIdentifier: UTType.fileURL.identifier, options: nil) { item, _ in
        let link = (item as? URL) ?? (item as? Data).flatMap { URL(dataRepresentation: $0, relativeTo: nil) }
        guard let url = link else { return cont.resume(returning: nil) }
        let open = url.startAccessingSecurityScopedResource()
        defer { if open { url.stopAccessingSecurityScopedResource() } }
        if let name = self.copyPicture(url, into: dir) { return cont.resume(returning: name) }
        let handle = try? FileHandle(forReadingFrom: url)
        let head = try? handle?.read(upToCount: 5)
        try? handle?.close()
        guard head == Data("%PDF-".utf8),
          case .saved(let name) = self.copyPdf(url, named: provider.suggestedName, into: dir)
        else { return cont.resume(returning: nil) }
        cont.resume(returning: name)
      }
    }
  }

  /** Every text and link in the share, as one `.txt` for the app to read. */
  private func saveText(_ providers: [NSItemProvider]) async -> String? {
    var parts: [String] = []
    for provider in providers {
      var part: String?
      if has(provider, .plainText) {
        part = await loadText(provider)
      } else if has(provider, .url), !has(provider, .fileURL) {
        part = await loadLink(provider)
      }
      if let part = part?.trimmingCharacters(in: .whitespacesAndNewlines),
        !part.isEmpty, !parts.contains(part) { parts.append(part) }
    }
    guard !parts.isEmpty, let dir = sharedFolder() else { return nil }
    let text = String(parts.joined(separator: "\n").prefix(maxText))
    let name = UUID().uuidString + ".txt"
    return (try? text.write(to: dir.appendingPathComponent(name), atomically: true, encoding: .utf8))
      != nil ? name : nil
  }

  private func loadText(_ provider: NSItemProvider) async -> String? {
    await withCheckedContinuation { cont in
      provider.loadItem(forTypeIdentifier: UTType.plainText.identifier, options: nil) { item, _ in
        switch item {
        case let text as String: cont.resume(returning: text)
        case let text as NSAttributedString: cont.resume(returning: text.string)
        case let data as Data: cont.resume(returning: String(data: data, encoding: .utf8))
        case let url as URL: cont.resume(returning: try? String(contentsOf: url, encoding: .utf8))
        default: cont.resume(returning: nil)
        }
      }
    }
  }

  private func loadLink(_ provider: NSItemProvider) async -> String? {
    await withCheckedContinuation { cont in
      provider.loadItem(forTypeIdentifier: UTType.url.identifier, options: nil) { item, _ in
        let url = (item as? URL) ?? (item as? Data).flatMap { URL(dataRepresentation: $0, relativeTo: nil) }
        cont.resume(returning: url?.absoluteString)
      }
    }
  }

  /** Extensions can't call `UIApplication.shared`; the app object is found
   up the responder chain. */
  private func open(_ url: URL) -> Bool {
    var r: UIResponder? = self
    while let next = r {
      if let app = next as? UIApplication {
        app.open(url, options: [:], completionHandler: nil)
        return true
      }
      r = next.next
    }
    return false
  }

  private func fail(_ message: String) {
    spinner.stopAnimating()
    label.text = message
    Task {
      try? await Task.sleep(for: .seconds(1.5))
      done()
    }
  }

  private func done() {
    extensionContext?.completeRequest(returningItems: nil)
  }
}
