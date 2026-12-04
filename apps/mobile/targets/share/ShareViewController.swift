import UIKit
import UniformTypeIdentifiers

/**
 The share sheet's "SpentOwl": copies the shared photo into the App Group
 (`SharedReceipts/`), leaves its name under `sharedReceipt` for the app
 (`src/lib/share-in.ts`), then opens the app, which reads it like a scanned
 receipt, or asks to sign in first. Nothing is sent from here.
 */
class ShareViewController: UIViewController {
  private let appGroup = "group.lol.u4.ft"
  private let pendingKey = "sharedReceipt"
  private let folder = "SharedReceipts"
  /** Wakes the app; `+native-intent.tsx` keeps it on the screen it was on. */
  private let openURL = URL(string: "financetracker://shared-receipt")!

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
    guard let provider = imageProvider() else {
      return fail("That isn't a photo SpentOwl can read.")
    }
    guard let name = await save(provider) else {
      return fail("Couldn't read that photo.")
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

  private func imageProvider() -> NSItemProvider? {
    let items = (extensionContext?.inputItems as? [NSExtensionItem]) ?? []
    return items.flatMap { $0.attachments ?? [] }
      .first { $0.hasItemConformingToTypeIdentifier(UTType.image.identifier) }
  }

  /** The photo as a file in the App Group; its file name, or nil. */
  private func save(_ provider: NSItemProvider) async -> String? {
    guard
      let dir = FileManager.default
        .containerURL(forSecurityApplicationGroupIdentifier: appGroup)?
        .appendingPathComponent(folder, isDirectory: true)
    else { return nil }
    try? FileManager.default.removeItem(at: dir)  // one pending receipt at a time
    try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)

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
