import UIKit
import UniformTypeIdentifiers

/**
 The share sheet's "SpentOwl": copies the shared photo (or, with no photo, a
 PDF bill) into the App Group (`SharedReceipts/`), leaves its name under
 `sharedReceipt` for the app (`src/lib/share-in.ts`), then opens the app,
 which reads a photo like a scanned receipt and attaches a PDF to a new
 entry, or asks to sign in first. Nothing is sent from here.
 */
class ShareViewController: UIViewController {
  private let appGroup = "group.lol.u4.ft"
  private let pendingKey = "sharedReceipt"
  private let folder = "SharedReceipts"
  /** Wakes the app; `+native-intent.tsx` keeps it on the screen it was on. */
  private let openURL = URL(string: "financetracker://shared-receipt")!
  /** The API's per-file limit (attachment-service.ts MAX_ATTACHMENT_BYTES). */
  private let maxPdfBytes = 10 * 1024 * 1024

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
    let name: String
    if let provider = provider(for: .image) {
      guard let saved = await save(provider) else {
        return fail("Couldn't read that photo.")
      }
      name = saved
    } else if let provider = provider(for: .pdf) {
      switch await savePdf(provider) {
      case .saved(let saved): name = saved
      case .tooBig: return fail("That PDF is over 10 MB, the most an entry can attach.")
      case .failed: return fail("Couldn't read that PDF.")
      }
    } else {
      return fail("Share a photo or PDF of the receipt to add it.")
    }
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

  private func provider(for type: UTType) -> NSItemProvider? {
    let items = (extensionContext?.inputItems as? [NSExtensionItem]) ?? []
    return items.flatMap { $0.attachments ?? [] }
      .first { $0.hasItemConformingToTypeIdentifier(type.identifier) }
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
        let size = (try? url.resourceValues(forKeys: [.fileSizeKey]).fileSize) ?? 0
        if size > self.maxPdfBytes { return cont.resume(returning: .tooBig) }
        var base = (suggested ?? url.deletingPathExtension().lastPathComponent)
        if base.lowercased().hasSuffix(".pdf") { base = String(base.dropLast(4)) }
        base = base.replacingOccurrences(
          of: "[^A-Za-z0-9_-]+", with: "_", options: .regularExpression)
        base = String(base.trimmingCharacters(in: CharacterSet(charactersIn: "_")).prefix(60))
        if base.isEmpty { base = "Receipt" }
        let name = "\(UUID().uuidString)--\(base).pdf"
        let ok = (try? FileManager.default.copyItem(at: url, to: dir.appendingPathComponent(name))) != nil
        cont.resume(returning: ok ? .saved(name) : .failed)
      }
    }
  }

  /** The photo as a file in the App Group; its file name, or nil. */
  private func save(_ provider: NSItemProvider) async -> String? {
    guard let dir = sharedFolder() else { return nil }

    // The file as shared (HEIC/JPEG/PNG), without decoding it here: a large
    // photo decoded would go past a share extension's memory limit.
    if let name = await copyFile(provider, into: dir) { return name }
    // Some apps share an image object instead of a file.
    return await withCheckedContinuation { cont in
      _ = provider.loadObject(ofClass: UIImage.self) { obj, _ in
        guard let image = obj as? UIImage, let data = image.jpegData(compressionQuality: 0.9)
        else { return cont.resume(returning: nil) }
        let name = UUID().uuidString + ".jpg"
        let ok = (try? data.write(to: dir.appendingPathComponent(name))) != nil
        cont.resume(returning: ok ? name : nil)
      }
    }
  }

  private func copyFile(_ provider: NSItemProvider, into dir: URL) async -> String? {
    await withCheckedContinuation { cont in
      _ = provider.loadFileRepresentation(forTypeIdentifier: UTType.image.identifier) { url, _ in
        // `url` is deleted when this returns, so copy it now.
        guard let url else { return cont.resume(returning: nil) }
        let ext = url.pathExtension.isEmpty ? "jpg" : url.pathExtension.lowercased()
        let name = UUID().uuidString + "." + ext
        let ok = (try? FileManager.default.copyItem(at: url, to: dir.appendingPathComponent(name))) != nil
        cont.resume(returning: ok ? name : nil)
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
